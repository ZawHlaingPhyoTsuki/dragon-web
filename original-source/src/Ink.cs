using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;

// Paint small repeating botanical motifs into alpha atlases at startup.
// There are no downloaded sprites or baked image backplates.
sealed partial class Ink:IDisposable{
    Bitmap image;Graphics g;Rand rng;
    int size;
    public Ink(int res,int seed){
        size=res;image=new Bitmap(res,res,PixelFormat.Format32bppArgb);
        g=Graphics.FromImage(image);g.SmoothingMode=SmoothingMode.AntiAlias;g.Clear(Color.Transparent);
        rng=new Rand(seed);
    }
    static Color Tint(float r,float g,float b){return Color.FromArgb((int)(M.Sat(r)*255),(int)(M.Sat(g)*255),(int)(M.Sat(b)*255));}
    void Shape(Color color,params PointF[] path){using(SolidBrush brush=new SolidBrush(color))g.FillPolygon(brush,path);}
    void Stroke(Color c,float w,PointF p,PointF q){using(Pen pen=new Pen(c,w))g.DrawLine(pen,p,q);}
    static PointF Pt(float x,float y){return new PointF(x,y);}
    static PointF Offset(PointF p,float x,float y){return Pt(p.X+x,p.Y+y);}
    static PointF Lerp(PointF a,PointF b,float t){return Pt(M.Lerp(a.X,b.X,t),M.Lerp(a.Y,b.Y,t));}
    Device.Tex Bake(Device d){
        byte[] rgba=new byte[size*size*4];g.Flush();
        BitmapData b=image.LockBits(new Rectangle(0,0,size,size),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
        Marshal.Copy(b.Scan0,rgba,0,rgba.Length);image.UnlockBits(b);
        for(int i=0;i<rgba.Length;i+=4){
            byte t=rgba[i];rgba[i]=rgba[i+2];rgba[i+2]=t;
        }
        return d.Texture(rgba,size,size);
    }
    public void Dispose(){g.Dispose();image.Dispose();}
    void Blade(float x,float y,float dx,float h,float w,Color col){
        PointF[] path=new PointF[16];
        for(int i=0;i<=7;i++){
            float s=i/7f;float r=w*(1-s*s)*.5f;
            path[i]=Pt(x+dx*s*s-r,y-h*s);
            path[15-i]=Pt(x+dx*s*s+r,y-h*s);
        }
        Shape(col,path);
    }
    public static Device.Tex Grass(Device d){
        using(Ink k=new Ink(512,917)){
            Rand r=k.rng;
            for(int i=0;i<86;i++){
                float x=r.Range(87,427),dx=r.Range(-97,91),w=r.Range(3,8);
                float h=r.Range(115,373)*(1-.23f*M.Abs(x-260)/170);
                k.Blade(x,518,dx,h,w,Tint(r.Range(.39f,.95f),0,r.F()));
            }
            for(int i=0;i<13;i++){
                float x=r.Range(84,398),dx=r.Range(-32,63),h=r.Range(287,410),size=r.Range(.61f,1.1f);
                float b=r.Range(.68f,.97f);
                k.Blade(x,521,dx,h,3.4f,Tint(b,0,.5f));
                for(int j=0;j<33;j++){
                    float a=j/33f;
                    k.Blade(x+dx+11*a,521-h-a*83*size,r.Range(-13,17)*size*(1-.67f*a),r.Range(13,34)*size,r.Range(1.5f,4.2f),Tint(r.Range(.76f,1),r.Range(.54f,1),.3f));
                }
            }
            return k.Bake(d);
        }
    }
}