Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System.Drawing;
public class Masks{
 public static void Build(string path){
 using(var b=new Bitmap(path+"/live.png")){
 for(int y=0;y<b.Height;y++)for(int x=0;x<b.Width;x++){
 var c=b.GetPixel(x,y);int peak=x<350?150:x<700?170:244;
 int shade=System.Math.Min(185,(int)System.Math.Round(127.5*System.Math.Max(c.R,System.Math.Max(c.G,c.B))/peak));
 b.SetPixel(x,y,Color.FromArgb(c.A,x>=350&&x<700?255:0,shade,x>=700?255:0));}
 b.Save(path+"/mask.png",System.Drawing.Imaging.ImageFormat.Png);}
 }}
"@
[Masks]::Build("$pwd")
