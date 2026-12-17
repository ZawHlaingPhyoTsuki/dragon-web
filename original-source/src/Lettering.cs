using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using P=System.IntPtr;

class Lettering{
    Device d;Device.Tex title,help,pause;
    P vs,ps,caption,mist;
    Device.Tex strip;
    string lastCaption;
    int plate=-1;
    float[] data=new float[512];
    byte[] panelPixels=new byte[1920*1080*4],stripPixels=new byte[840*179*4];
    static Color paper=Color.FromArgb(255,252,243,215),brass=Color.FromArgb(255,246,202,130);
    public Lettering(Device device){
        d=device;vs=d.Compile("Air","Panel",true);ps=d.Compile("Type","Title",false);
        caption=d.Compile("Type","Caption",false);mist=d.Compile("Type","Mist",false);
        strip=d.Texture(stripPixels,840,179,87,4,false);
        title=d.Texture(panelPixels,1920,1080,87,4,false);
        help=d.Texture(panelPixels,1920,1080,87,4,false);pause=help;
    }
    static void Type(Graphics g,string words,string font,float size,float x,float y,Color color,bool middle=false,float tracking=0){
        using(Font f=new Font(font,size,FontStyle.Regular,GraphicsUnit.Pixel))
        using(SolidBrush ink=new SolidBrush(color))
        using(SolidBrush shade=new SolidBrush(Color.FromArgb(136,8,11,19)))
        using(StringFormat fmt=StringFormat.GenericTypographic){
            if(tracking==0){
                if(middle)x-=.5f*g.MeasureString(words,f,2048,fmt).Width;
                g.DrawString(words,f,shade,x+1,y+2,fmt);g.DrawString(words,f,ink,x,y,fmt);
                return;
            }
            float width=0,space=size*(size>40?.37f:.68f);
            foreach(char c in words)width+=c==' '?space:g.MeasureString(c.ToString(),f,100,fmt).Width+tracking;
            if(middle)x-=width*.5f;
            foreach(char c in words){
                if(c==' '){x+=space;continue;}
                string s=c.ToString();
                g.DrawString(s,f,shade,x+1,y+2,fmt);g.DrawString(s,f,ink,x,y,fmt);
                x+=g.MeasureString(s,f,100,fmt).Width+tracking;
            }
        }
    }
    static void Fade(Graphics g,int lo,int hi,int a,int b){
        Rectangle r=new Rectangle(0,lo,1920,hi-lo);
        using(LinearGradientBrush band=new LinearGradientBrush(new Point(0,lo-1),new Point(0,hi+1),
            Color.FromArgb(a,8,13,17),Color.FromArgb(b,8,13,17))){
            band.WrapMode=WrapMode.TileFlipY;g.FillRectangle(band,r);
        }
    }
    static void Crest(Graphics g,float x,float y,float size){
        GraphicsState saved=g.Save();
        g.TranslateTransform(x,y);g.ScaleTransform(size,size);
        using(Pen p=new Pen(brass,1.62f))using(SolidBrush gold=new SolidBrush(brass)){
            g.DrawEllipse(p,-8,-17,16,16);
            g.FillPolygon(gold,new PointF[]{new PointF(0,-10),new PointF(6,2),new PointF(0,19),new PointF(-6,2)});
            for(int dir=-1;dir<=1;dir+=2){
                for(int j=0;j<3;j++){
                    g.DrawBezier(p,3*dir,4+j*4,23*dir,-16+j*8,(32-j*6)*dir,1+j*6,(57-j*11)*dir,-18+j*11);
                }
            }
        }g.Restore(saved);
    }
    static void Key(Graphics g,string key,string label,int x,int y,int width){
        using(Pen p=new Pen(Color.FromArgb(165,235,207,153),1.25f))
        using(SolidBrush b=new SolidBrush(Color.FromArgb(74,11,16,19))){
            g.FillRectangle(b,x,y,width,39);g.DrawRectangle(p,x,y,width,39);
        }
        Type(g,key,"Segoe UI",18,x+width*.5f,y+6,brass,true,1.38f);
        Type(g,label,"Segoe UI",21,x+width+16,y+4,paper);
    }
    static void Title(Graphics g){
        Fade(g,0,324,141,0);Fade(g,852,1080,0,215);
        Crest(g,118,77,.83f);
        Type(g,"ABOVE THE","Segoe UI",18,181,65,brass,false,6.3f);
        Type(g,"Forgotten Kingdom","Constantia",61,72,97,paper,false,.82f);
    }
    internal static Bitmap Opening(){
        Bitmap img=new Bitmap(1920,1080,PixelFormat.Format32bppRgb);
        using(Graphics g=Graphics.FromImage(img)){
            g.SmoothingMode=SmoothingMode.AntiAlias;g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
            g.Clear(Color.FromArgb(12,26,34));
            if(System.IO.File.Exists("data/Cliff.png")){
                using(Bitmap cliff=new Bitmap("data/Cliff.png"))g.DrawImage(cliff,new Rectangle(0,0,1920,1080),0,0,1920,1080,GraphicsUnit.Pixel);
            }
            Title(g);
            Type(g,"LOADING","Segoe UI",17,960,965,paper,true,5.2f);
            using(Pen p=new Pen(Color.FromArgb(154,226,213,186),1))g.DrawLine(p,795,1012,1125,1012);
        }
        return img;
    }
    internal static void Loading(Graphics g,Bitmap img,int w,int h,float progress){
        g.DrawImage(img,new Rectangle(0,0,w,h),0,0,1920,1080,GraphicsUnit.Pixel);
        using(Pen p=new Pen(brass,Math.Max(1.7f,2.7f*w/1920f))){
            g.DrawLine(p,795*w/1920f,1012*h/1080f,(795+330*progress)*w/1920f,1012*h/1080f);
        }
    }
    void Upload(Bitmap bmp,Device.Tex target,byte[] buf){
        BitmapData pixels=bmp.LockBits(new Rectangle(0,0,bmp.Width,bmp.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
        Marshal.Copy(pixels.Scan0,buf,0,buf.Length);bmp.UnlockBits(pixels);
        d.Overwrite(target,buf);
    }
    static void Rule(Graphics g,int x,int y,int length){
        using(Pen p=new Pen(Color.FromArgb(82,232,197,143),1))g.DrawLine(p,x,y,x+length,y);
    }
    void Paint(int mode,Flight game,Device.Tex target){
        using(Bitmap bmp=new Bitmap(1920,1080,PixelFormat.Format32bppArgb))
        using(Graphics g=Graphics.FromImage(bmp)){
            g.SmoothingMode=SmoothingMode.AntiAlias;g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
            if(mode==0){
                Title(g);
                Fade(g,792,1079,0,71);
                string info=game.assist?"Wind assist on":"Wind assist off";
                Key(g,"G",info,838,910,44);
                Key(g,"SPACE","Take flight",697,974,97);Key(g,"F","Guided flight",944,974,44);
                Key(g,"H","Controls",1151,974,44);
            }else{
                g.Clear(Color.FromArgb(203,6,15,20));
                Crest(g,960,101,1.18f);
                Type(g,mode==2?"Flight paused":"Flight controls","Constantia",61,960,147,paper,true);
                Type(g,"Thread the six wind bells from the meadow to the cloud sea, or explore freely.","Segoe UI",23,960,242,paper,true);
                Type(g,"FLY","Segoe UI",17,379,336,brass,false,4.4f);
                Type(g,"PREFERENCES","Segoe UI",17,1087,336,brass,false,4.4f);
                Rule(g,379,374,622);Rule(g,1087,374,451);
                string[,] rows={
                    {"Space   /   A button","Leap or beat wings"},{"W  /  S","Climb or dive"},{"A  /  D","Bank and turn"},
                    {"Shift  /  Ctrl","Accelerate or slow"},{"Left drag   /   Left stick","Steer and pitch"},
                    {"Right drag   /   Right stick","Look around"},{"Mouse wheel","Chase distance"},
                    {"F   /   Y button","Guided flight or take over"},{"R   /   X button","Return to the perch"}
                };
                if(game.invert)rows[1,1]="Dive or climb";
                for(int i=0;i<rows.GetLength(0);i++){
                    Type(g,rows[i,0],"Segoe UI",22,379,393+i*48,brass);
                    Type(g,rows[i,1],"Segoe UI",23,694,392+i*48,paper);
                }
                string[] keys={"G","C","I","U"},labels={"Wind assist","Steady camera","Invert pitch","Graphics"};
                bool[] selected={game.assist,game.comfort,game.invert,game.ultra};
                for(int i=0;i<keys.Length;i++){
                    int y=393+58*i;
                    Key(g,keys[i],labels[i],1088,y,43);
                    string state=i==3?(game.ultra?"Ultra":"High"):(selected[i]?"On":"Off");
                    Type(g,state,"Segoe UI",22,1452,y+4,selected[i]?brass:paper);
                }
                Rule(g,1087,642,451);
                Type(g,"D-pad left, right, up and down toggle","Segoe UI",21,1088,668,paper);
                Type(g,"these four settings in order.","Segoe UI",21,1088,701,paper);
                Type(g,"P    Pause       M    Mute       F11    Window","Segoe UI",21,1088,759,brass);
                Type(g,"Esc    Resume or exit","Segoe UI",21,1088,793,brass);
                Type(g,"With wind assist on, release the controls near the gold trail to follow it.","Segoe UI",22,960,880,paper,true);
                Key(g,mode==2?"P":"H","Resume",881,950,46);
            }
            Upload(bmp,target,panelPixels);
        }
    }
    void Caption(string heading,string detail,float alpha,float shift){
        string label=heading+detail;
        if(lastCaption!=label){
            using(Bitmap bmp=new Bitmap(840,179,PixelFormat.Format32bppArgb))
            using(Graphics g=Graphics.FromImage(bmp)){
                g.SmoothingMode=SmoothingMode.AntiAlias;g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
                using(GraphicsPath path=new GraphicsPath()){
                    path.AddEllipse(2,1,836,176);
                    using(PathGradientBrush fade=new PathGradientBrush(path)){
                        fade.CenterColor=Color.FromArgb(186,6,17,22);fade.SurroundColors=new[]{Color.FromArgb(0,6,17,22)};
                        g.FillEllipse(fade,2,1,836,176);
                    }
                }
                if(detail.Length>0){
                    Type(g,detail,"Segoe UI",16,420,46,brass,true,3.48f);
                    Type(g,heading,"Constantia",39,420,76,paper,true);
                }else Type(g,heading,"Segoe UI",24,420,72,paper,true);
                Upload(bmp,strip,stripPixels);
            }
            lastCaption=label;
        }
        data[0]=alpha;data[1]=shift;d.Constants(data);
        d.Textures(8,strip);d.Programs(vs,caption);d.Full();
    }
    public void Draw(Flight game){
        int mode=game.help?1:game.paused?2:game.mode==Flight.State.Perched?0:-1;
        d.RenderTo(d.screen,null,false,0,1);
        if(mode>=0){
            int state=32*mode+(game.assist?1:0)+(game.comfort?2:0)+(game.invert?4:0)+(game.ultra?8:0);
            Device.Tex content=mode==0?title:mode==1?help:pause;
            if(plate!=state){Paint(mode,game,content);plate=state;}
            d.Textures(8,content);d.Programs(vs,ps);d.Full();
        }
        if(mode<=0&&game.noticeTime<2.51f&&game.veil==0){
            float t=game.noticeTime;
            if(mode!=0||!game.notice.StartsWith("Wind assist"))
                Caption(game.notice,"",M.Window(0,.13f,1.81f,2.5f,t),mode==0?-139:0);
        }else if(game.mode==Flight.State.Free&&mode<0&&game.bell>=0&&game.bellTime<2.411f){
            float t=game.bellTime;
            string sub=game.Found==6?"ALL SIX BELLS AWAKENED":"WIND BELL   "+game.Found+" / 6";
            Caption(Passage.Names[game.bell],sub,M.Window(0,.312f,1.47f,2.41f,t),16*M.S(.45f,0,t));
        }else if(mode<0&&game.mode==Flight.State.Leap&&game.elapsed<3.1f){
            float t=game.elapsed;
            Caption(game.assist?"Follow the gold trail or steer away":"Steer with WASD or drag     ·     G for wind assist","",M.Window(.14f,.53f,2.11f,3.08f,t),0);
        }
        if(game.veil>0&&!game.paused){
            data[0]=game.veil;data[2]=game.elapsed;d.Constants(data);
            d.Programs(vs,mist);d.Full();
        }
        d.StateMode(0,0);
    }
}
