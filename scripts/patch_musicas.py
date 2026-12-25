import io, re, sys

p = "index.html"
s = io.open(p, encoding="utf-8").read()

# 1) Botao de musicas: nome da faixa visivel dentro do botao + controle de proxima.
m = re.search(r'<button type="button" id="tMusic"[^>]*>.*?</button>', s, re.S)
if not m:
    print("ERRO: botao tMusic nao encontrado")
    sys.exit(1)
btn = m.group(0)
img = re.search(r'<img[^>]*>', btn)
if not img:
    print("ERRO: imagem do botao tMusic nao encontrada")
    sys.exit(1)
new_btn = (
    '<button type="button" id="tMusic" class="image-tab music-tab" '
    'aria-label="Aprendendo o ABC \u2014 tocar ou pausar m\u00fasica" '
    'title="Aprendendo o ABC \u2014 tocar ou pausar m\u00fasica">'
    + img.group(0)
    + '<span class="music-label">Aprendendo o ABC</span>'
    + '<span class="music-next" aria-hidden="true">\u23ed</span>'
    + '</button>'
)
if btn != new_btn:
    s = s.replace(btn, new_btn, 1)
    print("botao de musicas atualizado")
else:
    print("botao de musicas ja atualizado")

# 2) CSS do botao com nome e do controle de proxima.
css_marker = "/* MUSICAS: botao com nome da faixa */"
css = css_marker + """
.tabs button.image-tab.music-tab{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;aspect-ratio:auto;min-height:64px;padding:4px 2px;overflow:visible;line-height:1.1;position:relative}
.tabs button.image-tab.music-tab img{width:auto;height:44px;max-width:100%;flex:0 0 auto;border-radius:12px}
.tabs button.image-tab.music-tab .music-label{display:block;font-size:.62em;font-weight:700;line-height:1.1;text-align:center;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink)}
.tabs button.image-tab.music-tab .music-next{display:none;position:absolute;top:2px;right:2px;width:20px;height:20px;border-radius:50%;background:var(--ac);color:var(--on-ac);font-size:11px;line-height:20px;text-align:center;cursor:pointer}
.tabs button.image-tab.music-tab.multi .music-next{display:block}
"""
if css_marker not in s:
    if "</style>" not in s:
        print("ERRO: </style> nao encontrado")
        sys.exit(1)
    s = s.replace("</style>", css + "</style>", 1)
    print("css de musicas adicionado")
else:
    print("css de musicas ja presente")

# 3) Player com lista de musicas (facil de acrescentar novas faixas).
old_js = '''$("#tMusic").onclick=function(){
 try{
  var m=sfxMp3();
  if(!m)return;
  if(m.paused){m.volume=0.8;try{m.currentTime=0}catch(e){}m.play().catch(function(){});heard("sfx")}
  else{m.pause()}
 }catch(e){}
};'''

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
   musicaEl.onended=function(){if(MUSICAS.length>1){musicaProxima(true)}else{musicaLabel()}};
  }catch(e){musicaEl=null}
 }
 return musicaEl;
}
function musicaLabel(){
 var t=musicaAtual(),b=$("#tMusic");
 var el=document.querySelector("#tMusic .music-label");
 if(el)el.textContent=t?t.nome:"M\u00fasicas";
 if(b){
  if(t){b.setAttribute("aria-label",t.nome+" \u2014 tocar ou pausar m\u00fasica");b.title=t.nome}
  b.classList.toggle("multi",MUSICAS.length>1);
 }
}
function musicaProxima(auto){
 if(!MUSICAS.length)return;
 if(musicaEl){try{musicaEl.pause()}catch(e){}}
 musicaIdx=(musicaIdx+1)%MUSICAS.length;
 musicaEl=null;musicaLabel();
 if(auto){var m=musicaAudio();if(m){m.volume=0.8;m.play().catch(function(){})}}
}
$("#tMusic").onclick=function(ev){
 try{
  if(ev&&ev.target&&ev.target.closest&&ev.target.closest(".music-next")){ev.stopPropagation();musicaProxima(false);return}
  var m=musicaAudio();if(!m)return;
  if(m.paused){m.volume=0.8;m.play().catch(function(){});heard("sfx")}
  else{m.pause()}
 }catch(e){}
};
musicaLabel();'''

if old_js in s:
    s = s.replace(old_js, new_js, 1)
    print("player de musicas atualizado")
elif "var MUSICAS=[" in s:
    print("player de musicas ja atualizado")
else:
    print("ERRO: bloco onclick do tMusic nao encontrado")
    sys.exit(1)

io.open(p, "w", encoding="utf-8").write(s)
print("ok")
