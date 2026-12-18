using System;
using System.IO;
using System.Threading.Tasks;
partial class Fields{
    // A tile of chipped slate. Distorted, offset cells form fault systems of
    // different ages. The channels store two derivatives, cavity and mineral.
    static float Fault(float a,float b,int n,out float rock){
        int x=(int)Math.Floor(a),y=(int)Math.Floor(b);
        float d0=100,d1=100;rock=.5f;
        for(int j=y-1;j<=y+1;j++)for(int i=x-1;i<=x+1;i++){
            float p=i-a+.137f+.73f*Tile(i,j,4,n-1),q=j-b+.137f+.73f*Tile(i,j,13,n-1);
            float dist=p*p+q*q;
            if(dist<d0){d1=d0;d0=dist;rock=Tile(i,j,8,n-1);}
            else if(dist<d1)d1=dist;
        }
        return M.Root(d1)-M.Root(d0);
    }
    const int N=1024;
    public static Device.Tex Slate(Device d){
        const string cache="work/slate-1.bin";
        byte[] pixels=new byte[N*N*4];
        if(File.Exists(cache)&&new FileInfo(cache).Length==pixels.Length)
            return d.Texture(File.ReadAllBytes(cache),N,N);
        float[] z=new float[N*N];
        ParallelOptions workers=new ParallelOptions{MaxDegreeOfParallelism=7};
        Parallel.For(0,N,workers,j=>{
            float v=j/(float)N;
            for(int i=0;i<N;i++){
                float u=i/(float)N;
                int k=i+N*j;
                float soft=TileN(u*8,v*8,0,8),l=TileN(u*16,v*16,3,16);
                float m=TileN(u*32,v*32,8,32),p=TileN(u*64,v*64,2,64);
                float fleck=TileN(u*128,v*128,4,128);
                float r=TileN(u*256,v*256,0,256),fine=TileN(u*512,v*512,0,512),dust=Tile(i,j,0,1023);
                float a=u+.054f*(soft-.5f)+.0067f*(m-.5f)+.0013f*fleck+.00063f*fine;
                float b=v+.022f*(l-.5f)+.0021f*p+.00081f*r+.00049f*dust;
                float x,y,t;
                float wall=Fault(4*a+4*b,8*b-4*a,4,out x);
                float shelf=Fault(8*a,16*b+8*a,8,out y);
                float flint=Fault(16*a-16*b,32*b,16,out t);
                float broad=.32f*soft+.216f*l+.182f*m+.122f*p+.08f*fleck+.049f*r+.031f*fine;
                float rock=.52f*x+.27f*y+.21f*t;
                float cuts=M.S(.11f,.003f,wall)*.65f*M.S(.17f,.52f,p)
                     +M.S(.073f,0,shelf)*.47f*M.S(.3f,.6f,m)+.22f*M.S(.142f,.023f,flint)*M.S(.32f,.67f,fleck);
                float line=M.Abs(broad+.04f*rock-.487f);
                float seam=M.S(.0084f,.0008f,line)*M.S(.38f,.64f,p);
                float slope=.41f*rock+.43f*broad+.11f*M.S(.04f,.39f,wall)+.05f*M.S(.031f,.43f,shelf);
                z[k]=slope-.18f*cuts+.012f*fine+.007f*dust+.008f*seam;
                pixels[k*4+2]=Pack(.49f+(slope-.5f)*.88f-.59f*cuts+.072f*(fine-.51f)+.114f*(dust-.51f)+.172f*seam);
                pixels[k*4+3]=Pack(.19f*rock+.657f*broad+.153f*r+.279f*seam);
            }
        });
        Parallel.For(0,N,workers,j=>{
            for(int i=0;i<N;i++){
                int k=j*N+i;
                float du=z[j*N+((i-1)&1023)]-z[j*N+((i+1)&1023)];
                float dv=z[((j-1)&1023)*N+i]-z[((j+1)&1023)*N+i];
                pixels[k*4]=Pack(.5f+du*3.75f);pixels[k*4+1]=Pack(.5f+dv*3.75f);
            }
        });
        File.WriteAllBytes(cache,pixels);
        return d.Texture(pixels,N,N);
    }
}