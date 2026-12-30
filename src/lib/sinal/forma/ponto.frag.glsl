#version 300 es
precision mediump float;in vec4 cor;out vec4 o;void main(){vec2 q=gl_PointCoord-.5;float a=smoothstep(.5,.28,length(q))*cor.a;o=vec4(cor.rgb*a,a);}
