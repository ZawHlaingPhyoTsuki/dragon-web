using System;
using System.Threading.Tasks;
partial class Fields{
    // Seamless periodic value fields, authored at several physical scales.
    static float Tile(int x,int y,int z,int mask){
        return (M.Hash((uint)((x&mask)+(y&mask)*541+(z&mask)*532181+4235))>>8)*(1f/16777216);
    }
    static float TileN(float x,float y,float z,int n){
        int i=(int)Math.Floor(x),j=(int)Math.Floor(y),k=(int)Math.Floor(z);
        float a=M.Cub(x-i),b=M.Cub(y-j),c=M.Cub(z-k);
        int m=n-1;
        float lo=M.Lerp(M.Lerp(Tile(i,j,k,m),Tile(i+1,j,k,m),a),M.Lerp(Tile(i,j+1,k,m),Tile(i+1,j+1,k,m),a),b);
        if(c==0)return lo;
        return M.Lerp(lo,M.Lerp(M.Lerp(Tile(i,j,k+1,m),Tile(i+1,j,k+1,m),a),M.Lerp(Tile(i,j+1,k+1,m),Tile(i+1,j+1,k+1,m),a),b),c);
    }
    static byte Pack(float x){return (byte)(M.Sat(x)*255+.5f);}
    public static Device.Tex Grain(Device d){
        const int n=512;
        byte[] data=new byte[n*n*4];
        Parallel.For(0,n,y=>{
            for(int x=0;x<n;x++){
                float u=x/(float)n,v=y/(float)n;
                float a=TileN(u*8,v*8,0,8),b=TileN(u*16,v*16,0,16),c=TileN(u*32,v*32,0,32),
                    e=TileN(u*64,v*64,0,64),f=TileN(u*128,v*128,0,128),g=TileN(u*256,v*256,0,256),h=TileN(x,y,0,512);
                int k=(x+y*n)*4;
                data[k]=Pack(a*.45f+b*.236f+c*.14f+e*.087f+f*.05f+g*.024f+h*.013f);
                data[k+1]=Pack(c*.39f+e*.28f+f*.17f+g*.105f+h*.055f);
                data[k+2]=Pack(f*.53f+g*.31f+h*.16f);
                data[k+3]=Pack(h);
            }
        });
        return d.Texture(data,n,n);
    }
    public static Device.Tex Volume(Device d){
        const int n=96;byte[] field=new byte[n*n*n*4];
        Parallel.For(0,n,z=>{
            for(int y=0;y<n;y++)for(int x=0;x<n;x++){
                float u=x/(float)n,v=y/(float)n,w=z/(float)n;
                float a=TileN(u*4,v*4,w*4,4),b=TileN(u*8,v*8,w*8,8),c=TileN(u*16,v*16,w*16,16),
                    e=TileN(u*32,v*32,w*32,32),f=TileN(u*64,v*64,w*64,64);
                int k=((z*n+y)*n+x)*4;
                field[k]=Pack(a*.53f+b*.26f+c*.129f+e*.058f+f*.023f);
                field[k+1]=Pack(b*.52f+c*.285f+e*.135f+f*.06f);
                field[k+2]=Pack(c*.61f+e*.27f+f*.12f);
                field[k+3]=Pack(a);
            }
        });
        return d.Texture(field,n,n,28,4,false,n);
    }
}