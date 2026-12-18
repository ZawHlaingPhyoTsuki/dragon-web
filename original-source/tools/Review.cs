// Optional, CPU-only contact sheets and continuity checks for the completed NV12 packs.
// Built by tools/Review.ps1 as a separate program. Never loads the game renderer.
using System;
using System.IO;
using System.Globalization;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Threading;

unsafe static class RawReview{
    const int W=1920,H=1080,Cols=4,TileWidth=480,TileHeight=270;
    static byte[] packed=new byte[Capture.Bytes],previous=new byte[Capture.Bytes],rgba=new byte[W*H*4];
    static double highest,biggestJump,smallest=999,brightest,darkest=999;
    static int highestFrame,brightFrame,darkFrame,jumpFrame,smallFrame;
    static Bitmap image;
    static Graphics sheet;
    static Font font;
    static SolidBrush shade;
    static void Measure(int frame,StreamWriter csv){
        long total=0,sum=0,light=0,shadow=0;
        const int step=4,N=W*H/(step*step);
        for(int y=0;y<H;y+=step){
            int row=W*y;
            for(int x=0;x<W;x+=step){
                int i=row+x,d=packed[i]-previous[i];
                total+=packed[i];
                sum+=d<0?-d:d;
                if(packed[i]>233)light++;
                if(packed[i]<18)shadow++;
            }
        }
        double change=frame==0?0:sum/(double)N,avg=total/(double)N;
        double jump=Math.Abs(avg-last);
        if(frame>0&&change>highest){highest=change;highestFrame=frame;}
        if(frame>0&&jump>biggestJump){biggestJump=jump;jumpFrame=frame;}
        if(frame>0&&change<smallest){smallest=change;smallFrame=frame;}
        if(avg>brightest){brightest=avg;brightFrame=frame;}
        if(avg<darkest){darkest=avg;darkFrame=frame;}
        csv.WriteLine("{0},{1:F5},{2:F4},{3:F5},{4:F6},{5:F6}",frame,frame/60.0,avg,change,light/(double)N,shadow/(double)N);
        if(avg<17||avg>234||(frame>0&&sum==0))throw new InvalidDataException("Check frame "+frame+" for a flat image or identical adjacent frames.");
        last=avg;
    }
    static double last;
    static void Frame(int frame,int secStart,int secStop){
        if(frame%15!=0)return;
        if(image==null){
            image=new Bitmap(Cols*TileWidth,(secStop-secStart)*TileHeight,PixelFormat.Format24bppRgb);
            sheet=Graphics.FromImage(image);
            sheet.InterpolationMode=InterpolationMode.HighQualityBicubic;
            sheet.PixelOffsetMode=PixelOffsetMode.HighQuality;
            sheet.TextRenderingHint=System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
        }
        fixed(byte* p=packed)Film.Unpack(p,W,H,rgba);
        int x=TileWidth*((frame/15)%Cols),y=TileHeight*(frame/60-secStart);
        fixed(byte* b=rgba)using(Bitmap src=new Bitmap(W,H,W*4,PixelFormat.Format32bppRgb,new IntPtr(b))){
            sheet.DrawImage(src,new Rectangle(x,y,TileWidth,TileHeight),0,0,W,H,GraphicsUnit.Pixel);
        }
        sheet.FillRectangle(shade,x+8,y+TileHeight-27,103,20);
        sheet.DrawString(string.Format("{0:00.00} s    {1:0000}",frame/60.0,frame),font,Brushes.White,x+12,y+TileHeight-26);
        if(frame/60==secStop-1&&frame%60==45){
            string file=Path.Combine("review/v2",string.Format("capture-{0:00}-{1:00}.png",secStart,secStop));
            sheet.Dispose();image.Save(file,ImageFormat.Png);image.Dispose();image=null;
            Console.WriteLine(file);
        }
    }
    static int Main(){
        Thread.CurrentThread.CurrentCulture=CultureInfo.InvariantCulture;
        Thread.CurrentThread.Priority=ThreadPriority.BelowNormal;
        int secs=Capture.Next()/60;
        if(secs==0){Console.WriteLine("No full packs yet.");return 0;}
        Directory.CreateDirectory("review/v2");
        Directory.CreateDirectory("work");
        using(font=new Font("Segoe UI",13,FontStyle.Regular,GraphicsUnit.Pixel))
        using(shade=new SolidBrush(Color.FromArgb(157,14,21,27)))
        using(StreamWriter report=new StreamWriter("work/raw-review.csv",false)){
            report.WriteLine("frame,seconds,mean_Y,change_Y,near_white,near_black");
            for(int s=0;s<secs;s++){
                int start=s/4*4,stop=Math.Min(start+4,Journey.Seconds);
                bool make=secs>=stop&&!File.Exists(string.Format("review/v2/capture-{0:00}-{1:00}.png",start,stop));
                string path=string.Format("frames/second-{0:00}.nv12",s);
                using(FileStream stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite,65536,FileOptions.SequentialScan)){
                    if(stream.Length!=60L*Capture.Bytes)throw new InvalidDataException(path);
                    for(int i=0;i<60;i++){
                        int frame=s*60+i;
                        int read=stream.Read(packed,0,packed.Length);
                        if(read!=packed.Length)throw new EndOfStreamException();
                        Measure(frame,report);
                        if(make)Frame(frame,start,stop);
                        byte[] temp=previous;previous=packed;packed=temp;
                    }
                }
            }
        }
        string summary=string.Format(
            "{0} frames across {1} complete 60-frame packs. No sampled duplicates or blank frames.\r\n"+
            "Mean Y range {2:F2} at {3} to {4:F2} at {5}. Largest exposure step {6:F2} at {7}.\r\n"+
            "Mean absolute luma change {8:F3} at {9} to {10:F3} at {11}. Sampling grid is every fourth pixel in both axes.",
            secs*60,secs,darkest,darkFrame,brightest,brightFrame,biggestJump,jumpFrame,smallest,smallFrame,highest,highestFrame);
        File.WriteAllText("work/raw-review.txt",summary);Console.WriteLine(summary);return 0;
    }
}
