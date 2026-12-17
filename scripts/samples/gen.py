"""Draws the made-up sample documents shown on the case pages and /examples/.
Run: python3 scripts/samples/docs.py assets/samples   (needs Pillow and Liberation Sans)
Everything here is made up. Keep the SAMPLE watermark and the made-up company name."""
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H = 1275, 2600
M = 80
F = "/usr/share/fonts/truetype/liberation/LiberationSans-"
def font(sz, bold=False): return ImageFont.truetype(F + ("Bold" if bold else "Regular") + ".ttf", sz)
INK=(20,33,28); GRAY=(85,99,93); LINE=(150,160,155); GREEN=(15,90,66); TINT=(238,243,241)

def wrap(d, text, f, width):
    out=[]
    for para in text.split("\n"):
        words=para.split(" "); line=""
        for w in words:
            t=(line+" "+w).strip()
            if d.textlength(t, font=f)<=width: line=t
            else:
                if line: out.append(line)
                line=w
        out.append(line)
    return out

class Page:
    def __init__(s, docno, title):
        s.im=Image.new("RGB",(W,H),"white"); s.d=ImageDraw.Draw(s.im); s.y=M; s.blur=[]
        d=s.d
        d.rectangle([0,0,W,46],fill=(178,34,34))
        b="SAMPLE DOCUMENT  ·  made-up company  ·  for illustration only  ·  Bareun Food Compliance"
        f=font(20,True); d.text(((W-d.textlength(b,font=f))/2,12),b,fill="white",font=f)
        s.y=76
        d.text((M,s.y),"Example Kimchi Plant (made-up name)",fill=INK,font=font(24,True))
        f=font(20); t=docno; d.text((W-M-d.textlength(t,font=f),s.y+3),t,fill=GRAY,font=f)
        s.y+=40; d.line([M,s.y,W-M,s.y],fill=INK,width=3); s.y+=22
        f=font(40,True)
        for ln in wrap(d,title,f,W-2*M): d.text((M,s.y),ln,fill=INK,font=f); s.y+=50
        s.y+=8
    def h(s,text):
        s.y+=14; f=font(27,True)
        s.d.text((M,s.y),text,fill=GREEN,font=f); s.y+=40
    def p(s,text,sz=24,color=INK,bold=False,indent=0):
        f=font(sz,bold)
        for ln in wrap(s.d,text,f,W-2*M-indent): s.d.text((M+indent,s.y),ln,fill=color,font=f); s.y+=int(sz*1.35)
        s.y+=6
    def bullets(s,items,sz=23):
        f=font(sz)
        for it in items:
            lines=wrap(s.d,it,f,W-2*M-30)
            s.d.text((M+6,s.y),"•",fill=INK,font=f)
            for ln in lines: s.d.text((M+30,s.y),ln,fill=INK,font=f); s.y+=int(sz*1.35)
            s.y+=5
    def table(s,cols,rows,widths,sz=21,head=True,blurcells=()):
        d=s.d; f=font(sz); fb=font(sz,True); pad=10; x0=M
        tw=W-2*M; ws=[int(tw*w) for w in widths]; ws[-1]=tw-sum(ws[:-1])
        allrows=([cols] if head else [])+rows
        for ri,row in enumerate(allrows):
            ishead=head and ri==0
            cells=[wrap(d,str(c),fb if (ishead or ci==0) else f,ws[ci]-2*pad) for ci,c in enumerate(row)]
            rh=max(len(c) for c in cells)*int(sz*1.3)+2*pad
            if ishead: d.rectangle([x0,s.y,x0+tw,s.y+rh],fill=TINT)
            x=x0
            for ci,lines in enumerate(cells):
                yy=s.y+pad
                for ln in lines:
                    d.text((x+pad,yy),ln,fill=INK,font=fb if (ishead or ci==0) else f); yy+=int(sz*1.3)
                if (ri-(1 if head else 0),ci) in blurcells: s.blur.append((x+2,s.y+2,x+ws[ci]-2,s.y+rh-2))
                d.rectangle([x,s.y,x+ws[ci],s.y+rh],outline=LINE,width=1); x+=ws[ci]
            s.y+=rh
        s.y+=14
    def fields(s,pairs,sz=22,lw=0.27,blurkeys=()):
        rows=[[k,v] for k,v in pairs]
        s.table(None,rows,[lw,1-lw],sz=sz,head=False,blurcells={(i,1) for i,(k,v) in enumerate(pairs) if k in blurkeys})
    def sign(s,items):
        s.y=s.y+30; d=s.d; f=font(21); n=len(items); cw=(W-2*M)//n
        for i,(lab,val) in enumerate(items):
            x=M+i*cw
            d.text((x,s.y),lab,fill=GRAY,font=f)
            d.text((x,s.y+34),val,fill=INK,font=font(24))
            d.line([x,s.y+70,x+cw-30,s.y+70],fill=LINE,width=2)
            s.blur.append((x,s.y+28,x+cw-30,s.y+66))
    def finish(s,path,page,pages):
        global H
        HH=max(1650,s.y+130)
        s.im=s.im.crop((0,0,W,HH)); s.d=ImageDraw.Draw(s.im); H=HH
        for b in s.blur:
            reg=s.im.crop(b).filter(ImageFilter.GaussianBlur(9)); s.im.paste(reg,b[:2])
        d=s.d; f=font(19); t=f"Page {page} of {pages}"; d.text((W-M-d.textlength(t,font=f),H-46),t,fill=GRAY,font=f)
        d.text((M,H-46),"Sample by Bareun Food Compliance. Not a real company's document. Do not copy for use.",fill=GRAY,font=f)
        # diagonal watermark
        wm=Image.new("RGBA",(W*2,H*2),(0,0,0,0)); wd=ImageDraw.Draw(wm); wf=font(64,True)
        t="SAMPLE  ·  MADE-UP COMPANY"
        tw=wd.textlength(t,font=wf)
        for row in range(0,H*2,300):
            off=(row//300)%2*(tw/2)
            x=-off
            while x<W*2: wd.text((x,row),t,fill=(178,34,34,40),font=wf); x+=tw+120
        wm=wm.rotate(28,resample=Image.BICUBIC,center=(W,H)).crop((W//2,H//2,W//2+W,H//2+H))
        out=s.im.convert("RGBA"); out.alpha_composite(wm); out=out.convert("RGB")
        out.save(path,"WEBP",quality=82,method=6)
        # smaller copy for the page; the full size opens from the link
        out.resize((640,round(out.height*640/W)),Image.LANCZOS).save(path.replace(".webp","-640.webp"),"WEBP",quality=80)
