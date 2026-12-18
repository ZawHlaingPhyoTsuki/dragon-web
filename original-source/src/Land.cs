using System;
using System.IO;
using System.Collections.Generic;
using System.Threading.Tasks;

// Coordinates in metres. The square grid uses geometric spacing in the far ranges.
// Terrain, vegetation placement, rivers and collision share the very same surface.
class Land {
    const int CacheVersion=11;
    public float[] xs,zs;
    public float[] heights,ambient;
    public int nx,nz;
    public const float Sea=0;
    struct Tile {
        public V p;public float rad;public int first,count;
    }
    List<Tile> tiles=new List<Tile>();
    Batch batch;
    static float[] Axis(float a,float b,float c){
        List<float> l=new List<float>();
        for(float x=a;x>=a-c;){
            l.Add(x);float t=a-x;x-=1.6f+M.Min(80,t*.0109f+M.Max(0,t-3060)*.0081f);
        }
        l.Reverse();
        for(float x=a+1.6f;x<b;x+=1.6f)l.Add(x);
        for(float x=b;x<b+c;){
            l.Add(x);float t=x-b;x+=1.6f+M.Min(80,t*.0109f+M.Max(0,t-3060)*.0081f);
        }
        return l.ToArray();
    }
    public Land(){
        xs=Axis(-144,144,12400);zs=Axis(-65,1585,12400);nx=xs.Length;nz=zs.Length;
        heights=new float[nx*nz];ambient=new float[nx*nz];
        if(!Cache(false)){
            Parallel.For(0,nz,new ParallelOptions{MaxDegreeOfParallelism=8},j=>{
                float z=zs[j],track=Journey.Route(z);
                for(int i=0;i<nx;i++)heights[i+j*nx]=Sculpt(xs[i],z,track);
            });
            Parallel.For(0,nz,new ParallelOptions{MaxDegreeOfParallelism=8},j=>{
                float z=zs[j];
                for(int i=0;i<nx;i++){
                    int id=i+j*nx;float y=heights[id],x=xs[i];
                    float exposure=0;
                    for(int q=0;q<6;q++){
                        float a=q*M.Pi/3;
                        float dx=M.Cos(a),dz=M.Sin(a);
                        float v=M.Max((Sample(x+dx*42,z+dz*42)-y)/42,(Sample(x+dx*133,z+dz*133)-y)/133);
                        exposure+=M.Limit(v,-.45f,1.8f);
                    }
                    ambient[id]=M.Limit(1-exposure*.053f,.39f,1.09f);
                }
            });Cache(true);
        }
        Console.WriteLine("Topography "+nx+" x "+nz);
    }
    bool Cache(bool save){
        string path="work/terrain-"+CacheVersion+".bin";
        byte[] tmp=new byte[heights.Length*4];
        if(save){
            using(FileStream f=File.Create(path)){
                Buffer.BlockCopy(heights,0,tmp,0,tmp.Length);f.Write(tmp,0,tmp.Length);
                Buffer.BlockCopy(ambient,0,tmp,0,tmp.Length);f.Write(tmp,0,tmp.Length);
            }return true;
        }
        if(!File.Exists(path)||new FileInfo(path).Length!=2*tmp.Length)return false;
        using(FileStream f=File.OpenRead(path)){
            f.Read(tmp,0,tmp.Length);Buffer.BlockCopy(tmp,0,heights,0,tmp.Length);
            f.Read(tmp,0,tmp.Length);Buffer.BlockCopy(tmp,0,ambient,0,tmp.Length);
        }return true;
    }
    static float Peak(float x,float z,float cx,float cz,float wx,float wz){
        float v=M.Sq((x-cx)/wx)+M.Sq((z-cz)/wz);
        return v>1?0:M.Sq(1-M.Root(v));
    }
    static float Ridge(float x,float z){return 1-M.Abs(2*M.N(x,z)-1);}
    static float Sculpt(float x,float z,float track){
        float d=x-track,abs=M.Abs(d),n=M.N(x*.008f+3,z*.008f),n2=M.N(x*.023f,z*.023f+85);
        float edge=M.Fb(.0041f*x+90,.0041f*z-2);
        float wx=x+260*(edge-.5f),wz=z+214*(M.Fb(.0038f*x,.0038f*z)-.5f);
        float m=M.Fb(wx*.00088f,wz*.00088f);
        float r=Ridge(wx*.00192f+8,wz*.00192f+3);
        float teeth=Ridge(wx*.0057f,wz*.0047f);
        float far=M.S(1120,6300,M.Max(M.Abs(x),M.Abs(z-1450)));
        float cut=M.N(wx*.00049f,wz*.00049f+70);
        float h=(m*.9f+r*.16f+cut*.37f+.055f*teeth-.625f);
        h=h*(1270+1860*far)+90*far;
        h+=far*165+2200*Peak(wx,wz,-1380,5400,3070,3020)+1367*Peak(wx,wz,2650,4920,2010,2170)
            +1230*Peak(wx,wz,-3120,2120,2070,1820)+1500*Peak(wx,wz,880,-3100,1910,2010);
        h+=M.S(-24,380,h)*((edge-.5f)*278+(n-.5f)*116+(n2-.5f)*42+17*(M.N(x*.07f,z*.07f)-.5f));
        // The old reservoir, scattered islets, and two framing ridges.
        float lake=M.Window(1730,2620,4290,5500,z)*M.S(1900,970,M.Abs(x+135*M.Sin(z*.005f)));
        h=M.Lerp(h,(edge-.53f)*398+(m-.5f)*289+(n2-.5f)*53-23,lake*.91f);
        float valley=M.Window(-850,-40,1610,2690,z);
        float width=412+89*M.Sin(z*.007f)+109*(edge-.5f);
        float ridge=M.S(126,654,abs)*M.S(1540,750,abs)*valley;
        h=h*(1-.33f*valley)+ridge*(144+230*edge+28*n+70*r);
        float reach=M.S(93,428,abs)*valley;
        h+=reach*(151*(M.Fb(wx*.014f,wz*.013f)-.5f)+63*(M.N(x*.054f+7,z*.053f)-.5f)+38*(M.N(x*.095f+7,z*.099f+3)-.5f));
        float inner=M.Window(-500,0,1550,2200,z)*M.S(width*1.7f,width*.66f,abs);
        float meadow=5.64f+M.Limit((481-z)*.0043f,-1.5f,1.4f)+1.1f*(n-.45f)+.26f*(n2-.5f);
        meadow+=M.S(10,204,abs)*(.9f+35*edge+21*(n-.5f));
        float river=148+42*M.Sin(z*.0082f)+22*M.Sin(.018f*z);
        river*=M.S(1002,758,z);
        float riverwidth=21+12*n+7*M.Sin(z*.015f);
        meadow-=15*M.S(riverwidth+17,riverwidth-11,M.Abs(x-river)+5*(n2-.5f))*M.Window(-100,220,889,972,z);
        h=M.Lerp(h,meadow,inner);
        // Volcanic rock walls of the throat. Their varying lips leave a clear air passage.
        float ravine=M.Window(816,1000,1530,1782,z);
        float lip=22+15*n+5*M.Sin(z*.043f)+5*M.Sin(z*.121f)+4*M.Sin(z*.0206f);
        float outcrop=M.N(x*.087f,z*.042f);
        float cliff=M.S(lip-6,lip+25+59*n,abs+29*(edge-.5f)+17*(n2-.5f)+10*(outcrop-.5f));
        float spine=37+40*M.Sin(.0103f*z+.66f*x*.01f)+84*edge+47*n+38*n2;
        float ravY=-9+cliff*spine+M.S(33,275,abs)*(53+72*teeth)+7*(n-.5f);
        ravY+=M.S(18,61,abs)*(22*(M.N(x*.051f,z*.073f)-.5f)+9*(M.N(x*.13f,z*.12f)-.5f));
        h=M.Lerp(h,ravY,ravine*M.S(492,186,abs));
        h=M.Lerp(h,-14+18*(n-.5f),M.S(115,27,abs)*M.Window(920,973,1890,2390,z));
        float spur=15-z-.014f*x*x+M.S(6,54,M.Abs(x))*12*(n2-.5f);
        float platform=M.S(-10,8,spur)*M.S(257+M.Max(0,-z)*.42f,62,M.Abs(x))*M.S(-691,-206,z);
        float top=197.3f- .017f*(z+3) + M.S(7,94,M.Abs(x)+M.Abs(z+3))*(48*(n-.5f)+15*(n2-.5f)+85*edge-42)
              +.28f*(M.N(.18f*x,.18f*z)-.5f);
        h=M.Lerp(h,top,platform);
        if(h>418){
            // Fluted faces, arêtes and gullies read as long contiguous
            // fractures in the high country, even at the horizon.
            float ridges=Ridge(wx*.00617f+.043f*n,wz*.00431f);
            float cuts=Ridge(wx*.01271f,wz*.00768f+n2*.14f);
            float rock=M.S(418,1170,h);
            h+=rock*(118*(ridges-.43f)+81*(cuts-.5f)+43*(n2-.44f))+.116f*rock*M.Max(0,h-671);
        }
        return Site.Terraces(x,z,h);
    }
    static int Find(float[] coords,float x){
        int lo=0,hi=coords.Length-1;
        while(hi-lo>1){int mid=(lo+hi)>>1;if(x>=coords[mid])lo=mid;else hi=mid;}
        return lo;
    }
    public float Sample(float x,float z){
        int i=Find(xs,x),j=Find(zs,z),k=i+j*nx;
        float u=M.Sat((x-xs[i])/(xs[i+1]-xs[i])),v=M.Sat((z-zs[j])/(zs[j+1]-zs[j]));
        return u<v?heights[k]+v*(heights[k+nx]-heights[k])+u*(heights[k+nx+1]-heights[k+nx]):
          heights[k]+u*(heights[k+1]-heights[k])+v*(heights[k+nx+1]-heights[k+1]);
    }
    public V Point(float x,float z){return new V(x,Sample(x,z),z);}
    public float Floor(V v){return M.Max(0,Sample(v.x,v.z));}
    public V Normal(float x,float z,float delta=2){
        return new V(Sample(x-delta,z)-Sample(x+delta,z),delta*2,Sample(x,z-delta)-Sample(x,z+delta)).Unit;
    }
    public void Upload(Device device){
        Vertex[] vertices=new Vertex[nx*nz];int[] indices=new int[(nx-1)*(nz-1)*6];int k=0;
        Parallel.For(0,nz,new ParallelOptions{MaxDegreeOfParallelism=8},j=>{
            int a=Math.Max(j-1,0),b=Math.Min(j+1,nz-1);
            for(int i=0;i<nx;i++){
                int l=Math.Max(i-1,0),r=Math.Min(i+1,nx-1),id=j*nx+i;
                float x=xs[i],y=heights[id],z=zs[j];
                V n=new V((heights[j*nx+l]-heights[j*nx+r])/(xs[r]-xs[l]),1,(heights[a*nx+i]-heights[b*nx+i])/(zs[b]-zs[a])).Unit;
                vertices[id]=new Vertex(new V(x,y,z),n,V.Y,0,x,z,ambient[id]);
            }
        });
        const int size=54;
        for(int j=0;j<nz-1;j+=size)for(int i=0;i<nx-1;i+=size){
            int x1=Math.Min(i+size,nx-1),z1=Math.Min(j+size,nz-1);
            Tile tile=new Tile{first=k};float top=-10000,bot=10000;
            for(int z=j;z<=z1;z++)for(int x=i;x<=x1;x++){
                int n=z*nx+x;top=M.Max(heights[n],top);bot=M.Min(heights[n],bot);
                if(z==z1||x==x1)continue;
                indices[k++]=n;indices[k++]=n+nx;indices[k++]=n+nx+1;
                indices[k++]=n;indices[k++]=n+nx+1;indices[k++]=n+1;
            }
            V lo=new V(xs[i],bot,zs[j]),hi=new V(xs[x1],top,zs[z1]);
            tile.p=(lo+hi)*.5f;tile.rad=(hi-lo).Len*.5f;tile.count=k-tile.first;tiles.Add(tile);
        }
        batch=new Batch(device,vertices,indices);
    }
    public void Draw(Device d,Camera cam,int pass,V center,float extent){
        float tan=cam.Tan;
        foreach(Tile tile in tiles){
            V v=tile.p-(pass==0?cam.p:center);
            if(pass==0){
                float z=v.Dot(cam.axis.f);if(z<-tile.rad)continue;
                if(M.Abs(v.Dot(cam.axis.u))>z*tan+tile.rad*1.4f||M.Abs(v.Dot(cam.axis.r))>z*tan*1.778f+tile.rad*1.75f)continue;
            }else if(v.Len>extent*1.9f+tile.rad+330)continue;
            d.Draw(batch.vb,batch.ib,tile.count,tile.first);
        }
    }
}