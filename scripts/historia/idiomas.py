import sys; sys.argv=['x','--capitulos']; 
import re,difflib,unicodedata,numpy as np
from supertonic import TTS
from faster_whisper import WhisperModel
F={'pt':['O gato dorme perto da janela enquanto a chuva cai.','Quando a noite chegou, todos voltaram para casa em silêncio.','Ela comprou 12 livros em 1987.'],
'en':['The cat sleeps near the window while the rain falls.','When night came, everyone went home in silence.','She bought 12 books in 1987.'],
'es':['El gato duerme cerca de la ventana mientras cae la lluvia.','Cuando llegó la noche, todos volvieron a casa en silencio.','Ella compró 12 libros en 1987.'],
'fr':['Le chat dort près de la fenêtre pendant que la pluie tombe.','Quand la nuit est venue, tout le monde est rentré en silence.','Elle a acheté 12 livres en 1987.'],
'de':['Die Katze schläft am Fenster, während der Regen fällt.','Als die Nacht kam, gingen alle schweigend nach Hause.','Sie kaufte 12 Bücher im Jahr 1987.'],
'it':['Il gatto dorme vicino alla finestra mentre cade la pioggia.','Quando venne la notte, tutti tornarono a casa in silenzio.','Ha comprato 12 libri nel 1987.'],
'nl':['De kat slaapt bij het raam terwijl de regen valt.','Toen de nacht kwam, ging iedereen in stilte naar huis.','Ze kocht 12 boeken in 1987.'],
'sv':['Katten sover vid fönstret medan regnet faller.','När natten kom gick alla hem i tystnad.','Hon köpte 12 böcker 1987.'],
'pl':['Kot śpi przy oknie, gdy pada deszcz.','Kiedy nadeszła noc, wszyscy wrócili do domu w ciszy.','Kupiła 12 książek w 1987 roku.'],
'ru':['Кошка спит у окна, пока идёт дождь.','Когда наступила ночь, все молча вернулись домой.','Она купила 12 книг в 1987 году.'],
'tr':['Kedi, yağmur yağarken pencerenin yanında uyuyor.','Gece olunca herkes sessizce eve döndü.','1987 yılında 12 kitap satın aldı.'],
'ar':['القطة تنام قرب النافذة بينما يهطل المطر.','عندما جاء الليل عاد الجميع إلى البيت في صمت.','اشترت 12 كتابا في عام 1987.'],
'hi':['बारिश के दौरान बिल्ली खिड़की के पास सोती है।','जब रात हुई तो सब चुपचाप घर लौट गए।','उसने 1987 में 12 किताबें खरीदीं।'],
'ja':['雨が降る間、猫は窓のそばで眠っています。','夜になると、みんな静かに家に帰りました。','彼女は1987年に12冊の本を買いました。'],
'ko':['비가 내리는 동안 고양이는 창가에서 잔다.','밤이 되자 모두 조용히 집으로 돌아갔다.','그녀는 1987년에 책 12권을 샀다.']}
n=lambda s:''.join(c for c in unicodedata.normalize('NFKC',s.lower()) if c.isalnum())
t=TTS(model='supertonic-3');a=WhisperModel('medium',device='cpu',compute_type='int8')
for l,fs in F.items():
    for v in('F1','M1'):
        e=t.get_voice_style(v);r=[]
        for f in fs:
            w=t.synthesize(f,voice_style=e,total_steps=8,speed=1.05,lang=l)[0][0];k=int(len(w)*16000/t.sample_rate)
            x=np.interp(np.arange(k)*t.sample_rate/16000,np.arange(len(w)),w).astype(np.float32)
            o=' '.join(p.text for p in a.transcribe(x,language=l,beam_size=3)[0]);r.append((round(difflib.SequenceMatcher(None,n(f),n(o)).ratio(),2),o.strip()))
        print('IDIOMA',l,v,[q[0] for q in r],'|',r[2][1],flush=True)
