import io, sys

p = "index.html"
s = io.open(p, encoding="utf-8").read()

# 1) Se o patch anterior (audio nos efeitos) foi aplicado, reverter playSfx.
applied1 = '''var SFX_MP3="assets/catch_the_rhythm_high.mp3",sfxMp3El=null;
function sfxMp3(){
 try{if(!sfxMp3El){sfxMp3El=new Audio(SFX_MP3);sfxMp3El.preload="auto"}}catch(e){}
 return sfxMp3El;
}
function playSfx(kind){
 if(!cfg.sfx)return;
 ac();
 var m=sfxMp3();
 if(m){
  try{
   m.volume=0.8;
   try{m.currentTime=0}catch(e){}
   m.onended=function(){heard("sfx")};
   var mp=m.play();
   if(mp&&mp.catch)mp.catch(function(){playSfxFallback(kind)});
   return;
  }catch(e){}
 }
 playSfxFallback(kind);
}
function playSfxFallback(kind){
 var src=SFX_WAV[kind];'''

reverted1 = '''var SFX_MP3="assets/catch_the_rhythm_high.mp3",sfxMp3El=null;
function sfxMp3(){
 try{if(!sfxMp3El){sfxMp3El=new Audio(SFX_MP3);sfxMp3El.preload="auto"}}catch(e){}
 return sfxMp3El;
}
function playSfx(kind){
 if(!cfg.sfx)return;
 ac();
 var src=SFX_WAV[kind];'''

if applied1 in s:
    s = s.replace(applied1, reverted1)
    print("playSfx revertido")

# 2) Botao "Escutar musicas" toca o audio.
old = '$("#tMusic").onclick=function(){window.open("https://gemini.google.com/share/3c64aa765c7c8a8213a619ab501ff02d","_blank","noopener,noreferrer")};'
new = '''$("#tMusic").onclick=function(){
 try{
  var m=sfxMp3();
  if(!m)return;
  if(m.paused){m.volume=0.8;try{m.currentTime=0}catch(e){}m.play().catch(function(){});heard("sfx")}
  else{m.pause()}
 }catch(e){}
};'''

if old in s:
    s = s.replace(old, new)
    print("botao de musicas atualizado")
elif new in s:
    print("botao de musicas ja atualizado")
else:
    print("ERRO: bloco tMusic nao encontrado")
    sys.exit(1)

io.open(p, "w", encoding="utf-8").write(s)
print("ok")
