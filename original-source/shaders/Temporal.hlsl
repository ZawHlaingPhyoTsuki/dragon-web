// Camera reprojection plus local rigid reprojection on the rider and dragon.
// Half-float history stores signed linear depth. A negative depth identifies
// the moving subject, so foliage or sky can never persist over it.
Texture2D<float4> Now : register(t8);
Texture2D<float> Depth : register(t9);
Texture2D<float4> Past : register(t10);
Texture2D<float4> Material : register(t11);
float2 prior(float2 uv,float z,bool subject,out float oldZ){
    float3 world=EYE+viewRay(uv)*z;
    if(subject){
        float3 q=world-BEAST;
        world=C[36].xyz+dot(q,C[16].xyz)*C[37].xyz+dot(q,C[17].xyz)*C[38].xyz+dot(q,AHEAD)*C[39].xyz;
    }
    float3 v=world-C[32].xyz;
    oldZ=dot(v,C[35].xyz);
    float2 screen=float2(dot(v,C[33].xyz)/RATIO,-dot(v,C[34].xyz))/(max(.1,oldZ)*C[33].w);
    return screen*.5+.5;
}
float3 yc(float3 c){return float3(dot(c,float3(.25,.5,.25)),c.r-c.b,c.g-.5*(c.r+c.b));}
float3 color(float3 v){return v.x+float3(v.y-v.z,v.z,-v.y-v.z)*.5;}
float4 Resolve(Quad i):SV_Target{
    float2 uv=i.uv;
    float z=eyeZ(Depth.SampleLevel(PointClamp,uv,0));
    bool wyrm=abs(Material.SampleLevel(PointClamp,uv,0).w-.5625)<.0001;
    float oldZ;float2 p=prior(uv,z,wyrm,oldZ);
    float3 c=Now.SampleLevel(PointClamp,uv,0).rgb;
    float signedZ=wyrm?-z:z;
    if(C[32].w<.5||oldZ<.1||any(abs(p-.5)>.4996))return float4(c,signedZ);
    float3 old=yc(Past.SampleLevel(Clamp,p,0).rgb);
    float priorZ=Past.SampleLevel(PointClamp,p,0).a;
    float motion=length((p-uv+JITTER*PIXEL)/PIXEL);
    float3 lo=yc(c),hi=lo,m=lo,m2=lo*lo;
    [unroll]for(int j=-1;j<=1;j++)[unroll]for(int k=-1;k<=1;k++)if(j||k){
        float3 a=yc(Now.SampleLevel(Clamp,uv+float2(j,k)*PIXEL,0).rgb);
        lo=min(lo,a);hi=max(hi,a);m+=a;m2+=a*a;
    }
    m/=9;float3 sigma=sqrt(abs(m2/9-m*m));
    float factor=lerp(1.51,1.07,ease(2,32,motion));
    float3 radius=sigma*factor+.004;
    float3 stable=clamp(old,max(lo-.002,m-radius),min(hi+.002,m+radius));
    float err=abs(abs(priorZ)-oldZ)/(.041*oldZ+.085);
    float mix=.874-.165*ease(3,44,motion);
    mix*=1-.71*ease(.42,1.69,err);
    mix*=1-.62*ease(.037,.158,abs(old.x-stable.x));
    if(wyrm)mix*=.83;
    if(priorZ*signedZ<0)mix=0;
    return float4(lerp(c,color(stable),mix),signedZ);
}
float4 Display(Quad i):SV_Target{
    float2 uv=i.uv;float4 a=Now.SampleLevel(PointClamp,uv,0);
    float3 sum=Now.SampleLevel(Clamp,uv+PIXEL*float2(1,0),0).rgb+
       Now.SampleLevel(Clamp,uv-PIXEL*float2(1,0),0).rgb+
       Now.SampleLevel(Clamp,uv+PIXEL*float2(0,1),0).rgb+
       Now.SampleLevel(Clamp,uv-PIXEL*float2(0,1),0).rgb;
    float3 c=a.rgb+clamp((a.rgb-.25*sum)*.316,-.027,.027);
    if(a.w>0&&C[32].w>.5&&CALM<.5&&C[20].x>34){
        float zP;float2 last=prior(uv,a.w,false,zP);
        float2 vel=(last-uv)/PIXEL+JITTER;
        float velLen=length(vel);
        float2 blur=PIXEL*vel/max(.001,velLen)*min(10.8,velLen*(.00262/max(.008,C[34].w)))*ease(34,72,C[20].x);
        if(length(blur/PIXEL)>.71){
            float3 b=c;float count=1;
            [unroll]for(int j=1;j<7;j++){
                float2 du=blur*(j%2==1?-1:1)*((j+1)/2)/3.;
                float4 q=Now.SampleLevel(Clamp,uv+du,0);
                float w=1-ease(.026,.314,abs(q.w-a.w)/a.w);
                b+=w*q.rgb;count+=w;
            }
            c=b/count;
        }
    }
    return float4(saturate(c+(igrain(i.pos.xy)-.5)*.005),1);
}