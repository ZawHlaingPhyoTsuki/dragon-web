using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
static class Images{
    public static void Save(byte[] bgra,string path){
        using(Bitmap img=new Bitmap(1920,1080,PixelFormat.Format32bppRgb)){
            BitmapData b=img.LockBits(new Rectangle(0,0,img.Width,img.Height),ImageLockMode.WriteOnly,PixelFormat.Format32bppRgb);
            Marshal.Copy(bgra,0,b.Scan0,bgra.Length);img.UnlockBits(b);
            img.Save(path,path.EndsWith(".jpg")?ImageFormat.Jpeg:ImageFormat.Png);
        }
    }
    public static void Sheet(string output,string[] files,int cols,int w){
        int h=w*9/16,rows=(files.Length+cols-1)/cols;
        using(Bitmap img=new Bitmap(w*cols,h*rows))
        using(Graphics g=Graphics.FromImage(img)){
            g.InterpolationMode=InterpolationMode.HighQualityBicubic;
            for(int i=0;i<files.Length;i++)using(Image part=Image.FromFile(files[i])){
                g.DrawImage(part,new Rectangle(i%cols*w,i/cols*h,w,h));
            }
            img.Save(output,ImageFormat.Png);
        }
    }
}