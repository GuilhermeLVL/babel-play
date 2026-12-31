/* O tsuru olha para o ponteiro, bate as asas quando ele chega e levanta voo no toque. */
float c=impulso(2.8);p.xy+=vec2(.42*sin(K.z*2.2)*c,.46*c)+T*vec2(.14,.10)*Tf;p.xy*=1.-.16*c;
