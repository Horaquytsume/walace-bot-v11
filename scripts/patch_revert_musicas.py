#!/usr/bin/env python3
"""Reverte o botao de musicas ao formato anterior: sem nome dentro do botao e
sem botao de proxima faixa. Mantem a musica tocando/pausando no botao e a
lista MUSICAS facil de ampliar."""
import sys

P = "index.html"
s = open(P, encoding="utf-8").read()
orig = s

# 1) remove o bloco CSS do botao com nome
css_start = s.find("/* MUSICAS: botao com nome da faixa */")
if css_start != -1:
    css_end = s.find("</style>", css_start)
    if css_end != -1:
        s = s[:css_start] + s[css_end:]

# 2) remove nome e seta de dentro do botao; restaura rotulo acessivel
s = s.replace('<span class="music-label">Aprendendo o ABC</span><span class="music-next" aria-hidden="true">\u23ed</span>', "")
s = s.replace('aria-label="Aprendendo o ABC \u2014 tocar ou pausar m\u00fasica" title="Aprendendo o ABC \u2014 tocar ou pausar m\u00fasica"',
              'aria-label="Tocar ou pausar m\u00fasica" title="Tocar ou pausar m\u00fasica"')
s = s.replace('class="image-tab music-tab"', 'class="image-tab"')

# 3) JS: mantem MUSICAS e o play/pause, sem label/next
js_start = s.find("/* MUSICAS: para acrescentar uma faixa")
js_end = s.find('$("#tLessons").onclick', js_start)
if js_start != -1 and js_end != -1:
    new_js = '''/* MUSICAS: para acrescentar uma faixa, adicione uma linha em MUSICAS com nome e arquivo. */
var MUSICAS=[
 {nome:"Aprendendo o ABC",arquivo:"assets/catch_the_rhythm_high.mp3"}
];
var musicaIdx=0,musicaEl=null;
function musicaAtual(){return MUSICAS[musicaIdx]||null}
function musicaAudio(){
 var t=musicaAtual();if(!t)return null;
 if(!musicaEl||musicaEl.getAttribute("data-src")!==t.arquivo){
  try{
   musicaEl=new Audio(t.arquivo);musicaEl.preload="auto";musicaEl.setAttribute("data-src",t.arquivo);
  }catch(e){musicaEl=null}
 }
 return musicaEl;
}
$("#tMusic").onclick=function(){
 try{
  var m=musicaAudio();if(!m)return;
  if(m.paused){m.volume=0.8;m.play().catch(function(){});heard("sfx")}
  else{m.pause()}
 }catch(e){}
};
'''
    s = s[:js_start] + new_js + s[js_end:]

if s == orig:
    print("Nada a alterar")
    sys.exit(0)
open(P, "w", encoding="utf-8").write(s)
print("index.html atualizado")
