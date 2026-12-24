using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using static System.Math;

// Bind the generated decal art to the GLB UV footprints (pixel-edge coordinates).
const string src="work/pepsi-design/", dst="World Artwork/Pepsi - Fountain/ttdb_props_";
var art=new Tile(src+"splash.png");
var campaign=new Tile(src+"header.png");
var taps=new Tile(src+"drinks.png");
var hd=new Tile(src+"baseline/1-3710.png");
var body=new Tile(src+"baseline/2-2762.png");
var far=new Tile(src+"baseline/2-10623.png");
if(art.W!=2081||art.H!=756||campaign.W!=2172||campaign.H!=724||taps.W!=1536||taps.H!=1024)throw new Exception("Wrong source dimensions");
int Roundel(double u,double v){
    double radius=Sqrt(u*u+v*v);
    if(radius>0.970)return -1;
    if(radius>0.934)return unchecked((int)0xff060607);
    return art.At(683.3+312*u,363.5+317*v);
}
int Label(int i,double u,double v){
    // Leave wrap guard bands at valve edges. Use the source cell's own edge for padding.
    double w=i==0?.86:i==1?.88:i==2?.95:1.0;
    double x=(u-.5)/w+.5,y=Clamp(v,0,1);
    if(i<2) x=1-Abs(1-Abs(x)); else x=Clamp(x,0,1);
    return taps.At(i%3*512+2+507*x,i/3*512+2+507*y);
}
int Banner(double u,double v){
    // Maintain a round logo at 4.55:1 projected aspect, send ice to the left-side decal UV.
    double x=(u*818);
    double s=x<180?x*1.95:x<344?351+(x-180)*4.1:x<440?1023.4+(x-344)*1.23:x<608?1141.48+(x-440)*2.52:1564.84+(x-608)*2.45;
    return art.At(s,756*v);
}
// Sample each independently to preserve original rounded silhouettes and alpha bleed.
hd.Bake(4,88,828,296,6,(x,y)=>campaign.At((x-8)*2172/818,119+(y-90.5)*487/201.1),true);
hd.Bake(4,296,828,508,6,(x,y)=>Banner((x-7.75)/818.125,(y-300.75)/201.19),true);
// Circular side marks. The 24/7 decal is stored 90 degrees counter-clockwise.
hd.Bake(832,0,1024,316,6,(x,y)=>{
    var u=(160.2-y)/88.5;var v=(x-926)/88.5;
    return u*u+v*v>1?0:Roundel(u,v);
});
hd.Bake(828,316,1024,504,6,(x,y)=>Roundel((x-927.3)/93.1,(y-411.5)/86.9),true);
var vx=new double[]{89.06,258.44,429.44,599.37,768.56,938.56};
var edges=new int[]{0,174,344,514,684,854,1024};
for(int i=0;i<6;i++)body.Bake(edges[i],880,edges[i+1],1024,6,(x,y)=>Label(i,(x-vx[i])/159.5+.5,(y-883)/136.5));
// Batch LOD is a separate baked texture. The entire control panel here is upside down.
far.Bake(54,63,102,74,28,(x,y)=> x<55||x>=101||y<64||y>=73?unchecked((int)0xff161516):Banner((101-x)/46,(73-y)/9));
for(int i=0;i<6;i++){
    int rx=95-8*i;
    far.Bake(rx,57,rx+6,62,40,(x,y)=>Label(i,(rx+6-x)/6,(62-y)/5));
}
for(int i=0;i<2;i++) {
    int cx=i==0?16:89,cy=i==0?35:112;
    far.Bake(cx-9,cy-9,cx+9,cy+9,20,(x,y)=>{
        var u=(x-cx)/8.35;var v=(y-cy)/8.35;
        return u*u+v*v>1?unchecked((int)0xffcccccc):i==0?Roundel(u,v):Roundel(v,-u);
    });
}
far.Bake(20,19,31,27,22,(x,y)=>{
    var u=(x-21)/9.0;var v=(y-20)/5.2;
    return u>=0&&u<1&&v>=0&&v<1.0+Max(0,.28-u)*1.23 ? Banner(.533+.232*u,.126+.562*v):unchecked((int)0xffcccccc);
});
hd.Save(dst+"1_3-3710-Pepsi.png");body.Save(dst+"2_3-2762-Pepsi.png");far.Save(dst+"2_3-10623-Pepsi.png");

class Tile {
    public int W,H;
    int[] data;
    public Tile(string path) {
        using var b=new Bitmap(path);W=b.Width;H=b.Height;
        var d=b.LockBits(new Rectangle(0,0,W,H),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
        data=new int[W*H];Marshal.Copy(d.Scan0,data,0,data.Length);b.UnlockBits(d);
    }
    public int At(double x,double y)=>data[Clamp((int)y,0,H-1)*W+Clamp((int)x,0,W-1)];
    public void Bake(int x0,int y0,int x1,int y1,int n, Func<double,double,int> sample,bool preserveAlpha=false) {
        int count=n*n;
        Parallel.For(y0,y1,y=>{
            for(int x=x0;x<x1;x++){
                int a=0,r=0,g=0,b=0;
                for(int j=0;j<n;j++)for(int i=0;i<n;i++){
                    int p=sample(x+(i+.5)/n,y+(j+.5)/n);
                    int alpha=(p>>24)&255;
                    a+=alpha;r+=((p>>16)&255)*alpha;g+=((p>>8)&255)*alpha;b+=(p&255)*alpha;
                }
                int off=y*W+x;
                int rgb=a>0?((r+a/2)/a<<16)|((g+a/2)/a<<8)|((b+a/2)/a):data[off]&0xffffff;
                if(a==0&&!preserveAlpha)rgb=0x403f3e;
                data[off]=(preserveAlpha?data[off]&unchecked((int)0xff000000):((a+count/2)/count)<<24)|rgb;
            }
        });
    }
    public void Save(string path) {
        using var b=new Bitmap(W,H,PixelFormat.Format32bppArgb);
        var d=b.LockBits(new Rectangle(0,0,W,H),ImageLockMode.WriteOnly,PixelFormat.Format32bppArgb);
        Marshal.Copy(data,0,d.Scan0,data.Length);b.UnlockBits(d);b.Save(path,ImageFormat.Png);
    }
}
