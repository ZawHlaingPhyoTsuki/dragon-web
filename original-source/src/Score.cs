using System;
using System.IO;
using System.Collections.Generic;
using System.Threading.Tasks;

// "Where the river rises" — original 16-bar cue in 4/4. Every voice is
// synthesized here. No MIDI driver, soundfont, recorded sample or music loop.
sealed class Score{
    public const int Rate=48000,Length=Rate*Journey.Seconds;
    const float Beat=2f/3,Bar=Beat*4;
    static float[] sine;
    struct Track{
        public float[] l,r;
        public static Track Empty(){return new Track{l=new float[Length],r=new float[Length]};}
        public void Add(Track source,float level){for(int i=0;i<Length;i++){l[i]+=source.l[i]*level;r[i]+=source.r[i]*level;}}
        public void Place(int i,float a,float pan){
            l[i]+=a*(1-pan);r[i]+=a*(1+pan);
        }
    }
    static float S(float cycles){
        float p=(cycles-(int)cycles)*65536;
        int n=(int)p;float frac=p-n;
        return sine[n&65535]*(1-frac)+sine[(n+1)&65535]*frac;
    }
    static float Hz(float note){return 440*M.Pow(2,(note-69)/12);}
    static int At(float t){return (int)(Rate*t);}
    static int End(float t){return Math.Min(Length,At(t));}
    static float Decay(float seconds){return (float)Math.Exp(-1.0/Math.Max(1,Rate*seconds));}
    static float Noise(Rand rng){return rng.F()*2-1;}
    static float Envelope(float x,float duration,float attack,float release){
        return M.S(0,attack,x)*M.S(duration,duration-release,x);
    }
    // An ensemble of independently tuned oscillators. Vibrato starts after
    // the bow catches, and the upper partials respond to pressure.
    static void Strings(Track voice,Rand r,float start,float duration,int note,float gain,float pan,float pressure){
        int count=note<41?4:6;
        for(int k=0;k<count;k++){
            float phase=r.F(),tune=Hz(note+r.Range(-.102f,.102f))/Rate;
            float a=pan+r.Range(-.33f,.33f),wobble=r.Range(4.52f,5.65f),offset=r.F();
            float wob=r.Range(.0008f,.0039f);
            float level=gain/M.Root(count)*r.Range(.78f,1.17f);
            float onset=start+r.Range(0,.137f);
            int s=At(onset),e=End(onset+duration),begin=Math.Max(0,s);
            float attack=r.Range(.26f,.574f);
            for(int i=begin;i<e;i++){
                float t=(i-s)/(float)Rate;
                float env=Envelope(t,duration,attack,.869f);
                float arch=.73f+.276f*S(t*.292f-.16f)+.053f*S(t*2.82f+offset);
                phase+=tune*(1+wob*S(t*wobble+offset)*M.S(0,.42f,t)+.0013f*S(offset+t*.638f));
                if(phase>=1)phase-=1;
                float edge=env*arch*pressure;
                float body=S(phase)+.422f*S(phase*2+.081f)+.205f*S(phase*3+.174f);
                float grain=.239f*S(phase*4)+.201f*S(phase*5+.056f)+.098f*S(phase*6)
                    +.117f*S(phase*7+.14f)+.061f*S(phase*9)+.038f*S(phase*12+.176f);
                voice.Place(i,level*env*arch*(body+edge*grain),a);
            }
        }
    }
    static void Breath(Track voice,Rand r,float start,float duration,int note,float gain,float pan,float pickup){
        float phase=r.F(),tune=Hz(note)/Rate,wave=0,edge=0;
        int s=At(start),e=End(start+duration);
        for(int i=s;i<e;i++){
            float t=(i-s)/(float)Rate;
            float env=Envelope(t,duration,.112f,.26f)*(.883f+.113f*S(t*.837f));
            wave+=.42f*(Noise(r)-wave);edge+=.11f*(wave-edge);
            float drift=pickup*M.S(.136f,0,t)+.0063f*S(4.862f*t+.078f*S(.38f*t))*M.S(.24f,.561f,t);
            phase+=tune*(1+drift+wave*.018f-.016f*M.S(duration-.18f,duration,t));
            if(phase>=1)phase-=1;
            float reed=S(phase)+.263f*env*S(phase*2+.047f)+.081f*S(phase*3+.17f)+.038f*env*env*S(phase*4);
            float hiss=(wave-edge)*(.235f+.43f*M.S(.283f,0,t));
            voice.Place(i,gain*env*(reed+hiss),pan);
        }
    }
    static void Pluck(Track voice,Rand r,float start,int note,float gain,float pan,float decay,bool glass=false){
        float hz=Hz(note);
        int s=At(start),e=End(start+5*decay);
        float[] partials=glass?new float[]{1,2.013f,2.871f,4.71f,5.634f,8.866f}:new float[]{1,2.0006f,3.0052f,4.01f,5.02f,6.04f,7.06f,9.13f};
        for(int j=0;j<partials.Length;j++){
            float phase=r.F()*.08f,slope=hz*partials[j]/Rate;
            float amp=gain*M.Pow(.618f,j)*(j==2?1.14f:1);
            float damp=Decay(decay/(1+.21f*j));
            int peak=(int)(Rate*(glass?.008f:.002f));
            for(int i=s;i<e;i++){
                float t=(i-s)/(float)Rate;
                phase+=slope*(1+.005f*M.S(.076f,0,t));if(phase>1)phase-=1;
                amp*=damp;
                voice.Place(i,amp*S(phase)*M.Sat((i-s)/(float)peak),pan);
            }
        }
    }
    static void Drum(Track voice,Rand r,float start,float fundamental,float gain,float pan,float life){
        float amp=gain,decay=Decay(life),pitch=fundamental/Rate,phase=0;
        float pop=1,fall=Decay(.043f),attack=1,damp=Decay(.032f),shell=0;
        int s=At(start),e=End(start+life*5);
        for(int i=s;i<e;i++){
            phase+=pitch*(1+.67f*pop);
            pop*=fall;amp*=decay;attack*=damp;
            shell+=.48f*(Noise(r)-shell);
            float ring=S(phase)+.49f*S(phase*1.572f)+.29f*S(phase*2.182f)+.164f*S(phase*2.924f);
            voice.Place(i,amp*M.Sat((i-s)/89f)*(ring*.697f+.87f*shell*attack),pan);
        }
    }
    static readonly int[][] chords={
        new[]{38,45,50,57,64,69},new[]{34,41,46,53,60,62},new[]{36,43,48,55,62,64},new[]{38,45,50,53,57,65},
        new[]{34,41,46,53,57,62},new[]{41,48,53,57,60,67},new[]{36,43,48,55,60,64},new[]{31,38,46,53,57,62},
        new[]{34,41,46,53,60,65},new[]{33,40,45,52,57,64},new[]{31,38,46,53,58,62},new[]{34,41,46,53,60,65},
        new[]{36,43,48,55,62,67},new[]{38,45,50,57,62,66},new[]{31,38,47,55,59,62},new[]{38,45,50,57,62,66}
    };
    static float[] volume={.49f,.63f,.72f,.87f,.81f,.69f,.65f,.79f,.92f,.78f,1.04f,1.12f,.57f,1.21f,1.03f,.87f};
    static void Foundation(Track score){
        Rand r=new Rand(72);
        for(int b=0;b<16;b++){
            int[] chord=chords[b];float strength=volume[b];
            for(int j=0;j<chord.Length;j++){
                float level=(j==0?.097f:j<3?.064f:.048f)*strength;
                float pressure=(b==13?1.47f:.741f)*strength;
                Strings(score,r,b*Bar-.18f,Bar+.982f,chord[j],level,(j%2==0?-1:1)*(.117f+j*.037f),pressure);
            }
            if(b==3||b==10||b==11||b>=13)Strings(score,r,b*Bar-.184f,3.387f,chord[0]-12,.057f,0,.355f);
        }
    }
    static void Melody(Track score){
        Rand r=new Rand(24576);
        float[,] flute={
            {.48f,74,1.1f,.083f},{1.38f,69,1.36f,.083f},{2.63f,67,2.21f,.072f},{4.73f,65,.65f,.061f},
            {5.16f,62,2.07f,.083f},{8.26f,62,.73f,.089f},{8.79f,65,.736f,.081f},{9.36f,69,1.35f,.104f},
            {10.56f,67,.824f,.11f},{11.19f,69,1.49f,.1f},{12.57f,74,.826f,.073f},
            {13.63f,77,1.121f,.084f},{14.64f,74,1.57f,.077f},{16.42f,72,.75f,.084f},{17,67,1.61f,.089f},
            {19.18f,65,1.42f,.082f},{20.51f,62,1.56f,.082f},{22.56f,57,1.38f,.066f},{23.88f,60,1.08f,.068f},
            {24.87f,64,1.23f,.075f},{26.1f,67,1.52f,.093f},{27.32f,69,1.42f,.086f},{28.56f,74,1.913f,.095f},
            {30.33f,77,1.64f,.081f},{32.04f,79,1.417f,.062f},{34.61f,78,1.582f,.105f},{35.94f,76,.721f,.083f},
            {36.57f,74,1.101f,.116f},{37.46f,71,.95f,.084f},{38.21f,69,1.147f,.099f},{39.12f,67,.977f,.076f},
            {39.95f,74,2.626f,.093f}
        };
        for(int j=0;j<flute.GetLength(0);j++)Breath(score,r,flute[j,0],flute[j,2],(int)flute[j,1],flute[j,3],-.08f,j%4==1?.029f:-.038f);
        foreach(int index in new int[]{0,1,4,7,10,13,15}){
            Pluck(score,r,index*Bar+.026f,chords[index][4]+12,.087f,index%2==0?-.23f:.31f,1.731f,true);
        }
        // Strings answer the flute over a shifting six-note ostinato.
        int[] pick={1,3,4,2,5,4,3,2};
        for(int b=0;b<16;b++)for(int k=0;k<8;k++){
            if(b==12||(b==0&&k>2)||(b==15&&k>4))continue;
            if((b==1||b==2||b==8)&&k%2!=0)continue;
            float t=b*Bar+k*Beat*.5f+r.Range(.002f,.024f);
            int note=chords[b][pick[k]]+((b==5||b==6||b==14)?12:0);
            Pluck(score,r,t,note,r.Range(.043f,.072f)*(k==0?1.4f:1),r.Range(-.426f,.433f),.394f);
        }
        for(int k=0;k<9;k++)Pluck(score,r,34.045f+k*.073f,chords[13][k%5]+12*(k/5),.072f,.42f-.083f*k,.811f);
    }
    static void Rhythm(Track track){
        Rand r=new Rand(493);
        for(int b=1;b<16;b++){
            float t=b*Bar;
            if(b==12)continue;
            float a=.282f*volume[b];
            Drum(track,r,t,49.6f,a,0,.452f);
            if(b==15)continue;
            if(b>=3&&b<12||b>=13){
                Drum(track,r,t+Beat*1.483f,84.32f,a*.421f,-.281f,.247f);
                Drum(track,r,t+2*Beat+.011f,61.42f,a*.613f,.147f,.32f);
                Drum(track,r,t+3*Beat,92.65f,a*.481f,.361f,.179f);
                if(b%3!=1)Drum(track,r,t+3.506f*Beat,102.48f,a*.31f,-.12f,.186f);
            }
            if(b==2||b==7||b==11||b==14)for(int k=0;k<5;k++)Drum(track,r,t+(3+k*.186f)*Beat,137-k*13,.048f+k*.012f,.34f-k*.17f,.167f);
        }
    }
    static void Pass(Track track,Rand r,float at,float width,float level,float pan,float color){
        int lo=At(at-width*2.7f),hi=End(at+width*3);
        float a=0,b=0,c=0,d=0,phase=r.F();
        for(int j=Math.Max(0,lo);j<hi;j++){
            float x=(j/(float)Rate-at)/width;
            float power=M.Bell(x),f=M.S(-2,2,x);
            float s=Noise(r);
            a+=.012f*(s-a);b+=.0035f*(a-b);
            c+=(.053f+.31f*color+.095f*power)*(s-c);
            d+=.021f*(c-d);
            phase+=(67-23*f+31*color)/Rate;
            float v=(a-b)*3.86f+(c-d)*(.17f+.49f*color)+.082f*S(phase)*power;
            track.Place(j,v*power*level,pan*(.51f+.47f*f));
        }
    }
    static readonly float[] chimeHz={880,1046.50f,698.456f,880,783.99f,1174.66f};
    internal static float Bell(int index,float t){
        if(index<0||index>=6||t<=0||t>=2.44f)return 0;
        float f=chimeHz[index]*M.Tau*t;
        float attack=M.S(0,.009f,t)*M.S(2.44f,1.59f,t);
        float env=(float)Math.Exp(-2.161f*t);
        float a=M.Sin(f)+.386f*M.Sin(f*1.00263f);
        float air=M.Sin(f*2.015f)+.487f*M.Sin(f*2.79f);
        float harmony=M.Sin(f*1.4994f)*M.Window(.094f,.182f,.715f,1.771f,t);
        return attack*env*(.071f*a+.036f*env*air+.043f*harmony);
    }
    static void Environment(Track track){
        Rand r=new Rand(74191);
        for(int side=-1;side<=1;side+=2){
            float l=0,m=0,h=0,air=0,current=0,fizz=0;
            for(int i=0;i<Length;i++){
                float t=i/(float)Rate;
                float dive=M.Window(3.36f,7.02f,9.36f,12.76f,t);
                float speed=.164f+.65f*M.S(3,5,t)+.71f*dive-.56f*M.Window(28,32.8f,34,35.86f,t)-.3f*M.S(36,40,t);
                float stream=M.Window(18.5f,19.9f,26.7f,29.4f,t);
                float gust=.81f+.129f*S(t*.371f)+.051f*S(t*1.441f+side*.372f);
                float n=Noise(r);
                l+=.0116f*(n-l);m+=.00198f*(l-m);h+=.126f*(n-h);
                air+=.74f*(n-air);
                float rustle=M.Window(12.03f,14.32f,18.09f,19.93f,t);
                float wind=(l-m)*(.42f+.17f*speed)+.033f*(h-l)+.014f*air;
                current+=.041f*(Noise(r)-current);fizz+=.521f*(Noise(r)-fizz);
                float water=stream*((current*.22f+fizz*.052f)*(.85f+.183f*S(t*.73f+side*.15f)));
                float sound=wind*gust*speed+water+air*rustle*(.022f+.008f*S(t*8.3f));
                track.Place(i,sound*.669f,side*.867f);
            }
        }
        for(int j=0;j<Journey.Seconds*240;j++){
            float t=j/240f;
            Pose q=Journey.At(t),old=Journey.At(t-1f/240);
            if(M.Cos(q.phase)<0&&M.Sin(q.phase)<0&&M.Sin(old.phase)>=0&&q.flap>.13f){
                float strength=q.flap;
                Pass(track,r,t-.184f,.169f,.49f*strength,-.19f,.34f);
                Pass(track,r,t-.12f,.196f,.43f*strength,.54f,.38f);
                Drum(track,r,t-.23f,43,.18f*strength,0,.19f);
            }
        }
        Pass(track,r,3.25f,.228f,.59f,0,.41f);
        Pass(track,r,4.37f,.55f,.284f,-.42f,.66f);
        Pass(track,r,9.16f,.404f,.347f,.32f,.87f);
        for(int j=0;j<39;j++)Pass(track,r,r.Range(13,19),r.Range(.024f,.11f),r.Range(.064f,.184f),r.Range(-.86f,.89f),.85f);
        foreach(float t in new[]{13.27f,15.91f,18.81f,22.5f,26.39f})Pass(track,r,t,.113f,.238f,-.18f,.546f);
        float[] falls={20.42f,21.55f,23.64f,24.8f,25.43f,27.25f};
        for(int j=0;j<falls.Length;j++)Pass(track,r,falls[j],.41f,.331f,j==0||j==3||j==4?.69f:-.69f,.764f);
        Pass(track,r,34.51f,.873f,.261f,.13f,.92f);
        for(int j=0;j<6;j++){
            int start=(int)(Passage.Times[j]*Rate);
            for(int k=0;k<2.84f*Rate&&start+k<Length;k++){
                float t=k/(float)Rate;
                track.Place(start+k,Bell(j,t),j%2==0?.31f:-.31f);
                track.Place(start+k,.28f*Bell(j,t-.191f),j%2==0?-.67f:.67f);
            }
        }
        Pass(track,r,21.05f,.177f,.23f,.576f,.74f);
    }
    // Multi-delay diffuse hall. The loop is a normalized Hadamard scattering matrix.
    static void Hall(Track voice){
        int[] lengths={2341,2729,3253,3539,4027,4451,5039,5653};
        int[] indices=new int[8];float[][] delay=new float[8][];
        float[] taps=new float[8],low=new float[8];
        for(int q=0;q<8;q++)delay[q]=new float[lengths[q]];
        for(int i=0;i<Length;i++){
            for(int k=0;k<8;k++){
                float v=delay[k][indices[k]];low[k]+=.47f*(v-low[k]);taps[k]=low[k];
            }
            float wetL=taps[0]-taps[1]+taps[5]+taps[6];
            float wetR=taps[2]+taps[3]-taps[4]+taps[7];
            float l=voice.l[i],r=voice.r[i];
            for(int stride=1;stride<8;stride*=2)for(int j=0;j<8;j+=stride*2)for(int k=j;k<j+stride;k++){
                float a=taps[k],b=taps[k+stride];taps[k]=a+b;taps[k+stride]=a-b;
            }
            for(int k=0;k<8;k++){
                delay[k][indices[k]]=.276f*taps[k]+(k%2==0?l:r)*(k%3==1?-.354f:.354f);
                if(++indices[k]>=lengths[k])indices[k]=0;
            }
            voice.l[i]+=wetL*.281f;voice.r[i]+=wetR*.281f;
        }
    }
    static void Wave(string file,Track music,float gain){
        double e=0;float peak=0;
        using(BinaryWriter w=new BinaryWriter(File.Create(file))){
            w.Write(0x46464952);w.Write(36+4*Length);w.Write(0x45564157);w.Write(0x20746d66);
            w.Write(16);w.Write((short)1);w.Write((short)2);w.Write(Rate);w.Write(Rate*4);
            w.Write((short)4);w.Write((short)16);w.Write(0x61746164);w.Write(Length*4);
            float DCleft=0,DCright=0;
            for(int i=0;i<Length;i++){
                float scale=gain*Envelope(i/(float)Rate,Journey.Seconds,.112f,1.31f);
                DCleft+=.0024f*(music.l[i]-DCleft);DCright+=.0024f*(music.r[i]-DCright);
                float a=(float)Math.Tanh((music.l[i]-DCleft)*scale)*.948f;
                float b=(float)Math.Tanh((music.r[i]-DCright)*scale)*.948f;
                e+=a*a+b*b;
                peak=M.Max(peak,M.Max(M.Abs(a),M.Abs(b)));
                w.Write((short)(32767*a));w.Write((short)(32767*b));
            }
        }
        Console.WriteLine("{0}  peak {1:F2} dBFS  RMS {2:F2} dBFS",file,20*Math.Log10(peak),10*Math.Log10(e/(2*Length)));
    }
    public static void Make(){
        sine=new float[65536];for(int k=0;k<65536;k++)sine[k]=M.Sin(k*M.Tau/65536);
        var strings=Track.Empty();var solo=Track.Empty();var drums=Track.Empty();var sounds=Track.Empty();
        Parallel.Invoke(()=>Foundation(strings),()=>Melody(solo),()=>Rhythm(drums),()=>Environment(sounds));
        strings.Add(solo,1.05f);strings.Add(drums,.82f);Hall(strings);
        Wave("data/Music.wav",strings,1.17f);
        strings.Add(sounds,.87f);Wave("data/Journey.wav",strings,1.21f);
    }
}