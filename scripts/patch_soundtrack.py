import io, sys

p = "index.html"
s = io.open(p, encoding="utf-8").read()

if "SFX_MP3" in s:
    print("ja aplicado")
    sys.exit(0)

old1 = 'function playSfx(kind){\n if(!cfg.sfx)return;\n ac();\n var src=SFX_WAV[kind];'
new1 = '''var SFX_MP3="assets/catch_the_rhythm_high.mp3",sfxMp3El=null;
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

if s.count(old1) != 1:
    print("ERRO: bloco playSfx nao encontrado (ocorrencias=%d)" % s.count(old1))
    sys.exit(1)
s = s.replace(old1, new1)

old2 = '$("#tMusic").onclick=function(){window.open("https://gemini.google.com/share/3c64aa765c7c8a8213a619ab501ff02d","_blank","noopener,noreferrer")};'
new2 = '''$("#tMusic").onclick=function(){
 try{
  var m=sfxMp3();
  if(!m)return;
  if(m.paused){m.volume=0.8;try{m.currentTime=0}catch(e){}m.play().catch(function(){});heard("sfx")}
  else{m.pause()}
 }catch(e){}
};'''

if s.count(old2) != 1:
    print("ERRO: bloco tMusic nao encontrado (ocorrencias=%d)" % s.count(old2))
    sys.exit(1)
s = s.replace(old2, new2)

io.open(p, "w", encoding="utf-8").write(s)
print("patch aplicado")
