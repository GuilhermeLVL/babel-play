"""
A DUBLAGEM DE UMA HISTÓRIA ANIMADA (openspec `voz-boa-na-leitura`): a tradução de cada trecho, lida pela Supertonic 3 (os pesos
oficiais, a mesma voz da narração no aparelho), com o segundo em que cada palavra começa e o volume para as partículas.

    pip install supertonic==1.3.1 faster-whisper==1.2.1 soundfile
    python scripts/historia/dublar.py --capitulos 1 2 --idioma pt --voz F1

Cada trecho é ouvido por um Whisper: se o que ele entende se afasta do texto, a voz tenta de novo e fica a melhor leitura. O mesmo
Whisper dá o tempo das palavras. Sai em `public/historias/alice-N/<idioma>/` e no `pacote.json` (a chave é o idioma da dublagem).
Roda num executor do GitHub (pede cerca de 2 GB de memória): um capítulo leva de 10 a 20 minutos em CPU.
"""
import argparse, difflib, json, os, re, subprocess, tempfile, unicodedata
import numpy as np, soundfile as sf

DIGITOS = '0123456789abcdefghijklmnopqrstuvwxyz'
TAXA = 24000
BOM = 0.94
TENTATIVAS = 6


def letras(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if c.isalpha() and not unicodedata.combining(c))


def para_a_voz(s):
    s = re.sub(r'[“”"‘’]', '', s).replace('—', ', ').replace(' - ', ', ').replace('(', ', ').replace(')', ', ')
    s = re.sub(r'\s+([,.;:!?])', r'\1', re.sub(r'\s+', ' ', s))
    s = re.sub(r',\s*([,.;:!?])', r'\1', s)
    return re.sub(r'^[\s,;:-]+', '', s).strip()


def ouvir(asr, som, taxa, idioma):
    """O que o Whisper entende: as letras em sequência e o segundo de cada uma."""
    n = int(len(som) * 16000 / taxa)
    som16 = np.interp(np.arange(n) * taxa / 16000, np.arange(len(som)), som).astype(np.float32)
    partes, _ = asr.transcribe(som16, language=idioma, word_timestamps=True, beam_size=3, condition_on_previous_text=False)
    ls, ts = [], []
    for p in partes:
        for w in p.words or []:
            l = letras(w.word)
            for i, c in enumerate(l):
                ls.append(c)
                ts.append(w.start + (w.end - w.start) * i / len(l))
    return ''.join(ls), ts


def tempos_das_palavras(texto, ouvido, ts, dura):
    """O começo de cada palavra do texto, pelas letras que casam com o que foi ouvido; entre duas conhecidas, em proporção."""
    palavras, ini, tudo = texto.split(' '), [], ''
    for p in palavras:
        ini.append(len(tudo))
        tudo += letras(p) or 'a'
    par = {0: 0.0, len(tudo): dura}
    for x, y, n in difflib.SequenceMatcher(None, tudo, ouvido, autojunk=False).get_matching_blocks():
        for z in range(n):
            par.setdefault(x + z, ts[y + z])
    xs = sorted(par)
    ys = np.maximum.accumulate([par[x] for x in xs])
    out = []
    for i in ini:
        t = float(np.interp(i, xs, ys))
        out.append(round(max(t, out[-1] + 0.02 if out else 0), 2))
    return out


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--capitulos', nargs='+', type=int, required=True)
    a.add_argument('--idioma', default='pt')
    a.add_argument('--voz', default='F1')
    a.add_argument('--pasta', default='public/historias/alice-{n}')
    o = a.parse_args()
    from faster_whisper import WhisperModel
    from supertonic import TTS
    tts = TTS(model='supertonic-3')
    estilo = tts.get_voice_style(o.voz)
    asr = WhisperModel('small', device='cpu', compute_type='int8')
    taxa = tts.sample_rate

    for n in o.capitulos:
        raiz = o.pasta.format(n=n)
        pacote = json.load(open(f'{raiz}/pacote.json', encoding='utf-8'))
        saida = f'{raiz}/{o.idioma}'
        os.makedirs(saida, exist_ok=True)
        falas = []
        for ei, ep in enumerate(pacote['episodios'] + [pacote['resumo']]):
            for i, t in enumerate(ep['trechos']):
                texto, melhor = t['pt'], None
                for v in range(TENTATIVAS):
                    som = tts.synthesize(para_a_voz(texto), voice_style=estilo, total_steps=16, speed=1.0, lang=o.idioma)[0][0]
                    forte = np.where(np.abs(som) > 0.01)[0]
                    som = som[max(0, forte[0] - int(0.05 * taxa)): forte[-1] + int(0.14 * taxa)]
                    ouvido, ts = ouvir(asr, som, taxa, o.idioma)
                    nota = difflib.SequenceMatcher(None, letras(texto), ouvido, autojunk=False).ratio()
                    if melhor is None or nota > melhor[0]:
                        melhor = (nota, som, ouvido, ts)
                    if nota >= BOM:
                        break
                nota, som, ouvido, ts = melhor
                falas.append((ei, i, som, tempos_das_palavras(texto, ouvido, ts, len(som) / taxa), nota))
                if nota < 0.85:
                    print(f'ATENÇÃO cap {n} ep {ei + 1} trecho {i + 1} nota {nota:.2f}: {texto} | ouvido: {ouvido}', flush=True)
        tudo = np.concatenate([f[2] for f in falas])
        ganho = 0.095 / np.sqrt((tudo[np.abs(tudo) > 0.01] ** 2).mean())
        passo = taxa / 25
        env = [np.array([np.sqrt((s[int(j * passo): int((j + 1) * passo)] ** 2).mean()) for j in range(int(len(s) / passo))]) for _, _, s, _, _ in falas]
        teto = np.percentile(np.concatenate(env), 99)
        eps = pacote['episodios'] + [pacote['resumo']]
        for ep in eps:
            ep['vozes'][o.idioma] = {'audio': [], 'tempos': [], 'volume': []}
        for (ei, i, som, tt, _), e in zip(falas, env):
            nome = f"{'r' if ei == len(eps) - 1 else ei + 1}-{i:02d}.mp3"
            with tempfile.NamedTemporaryFile(suffix='.wav') as f:
                sf.write(f.name, np.clip(np.tanh(som * ganho * 1.05), -0.98, 0.98), taxa)
                subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f.name, '-ac', '1', '-ar', str(TAXA), '-b:a', '40k', f'{saida}/{nome}'], check=True)
            v = eps[ei]['vozes'][o.idioma]
            v['audio'].append(f'{o.idioma}/{nome}')
            v['tempos'].append({'dura': round(len(som) / taxa, 2), 'palavras': tt})
            v['volume'].append(''.join(DIGITOS[int(min(1, z / teto) ** 0.8 * 35)] for z in e))
        json.dump(pacote, open(f'{raiz}/pacote.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        notas = [f[4] for f in falas]
        print(f'capítulo {n}: {len(falas)} trechos, {len(tudo) / taxa / 60:.1f} min, nota mínima {min(notas):.2f}, média {np.mean(notas):.3f}, abaixo de {BOM}: {sum(x < BOM for x in notas)}', flush=True)


main()
