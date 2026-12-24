using System;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using System.Collections.Generic;
[assembly:AssemblyTitle("Taco Bell Standalone")]
[assembly:AssemblyDescription("Taco Bell full installer and uninstaller for 1.0.2.1")]
[assembly:AssemblyProduct("Taco Bell Standalone")]
[assembly:AssemblyVersion("2.0.0.0")]
[assembly:AssemblyFileVersion("2.0.0.0")]
internal static class Program{
    static string Guess(){
        var folder=new DirectoryInfo(AppDomain.CurrentDomain.BaseDirectory);
        for(int i=0;i<3&&folder!=null;i++,folder=folder.Parent)
            if(File.Exists(Path.Combine(folder.FullName,"levels.rpf")))return folder.FullName;
        try{
            var cfg=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),"app.skuza.vodka","launcher-config.json");
            var config=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(File.ReadAllText(cfg));
            var path=((Dictionary<string,object>)config["paths"])["gameDir"] as string;
            if(!String.IsNullOrWhiteSpace(path)&&File.Exists(Path.Combine(path,"levels.rpf")))return path;
        }catch(Exception){ }
        return "";
    }
    [STAThread] static int Main(string[] args){
        if(args.Length==0){
            Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new InstallerWindow(Guess()));return 0;
        }
        try{
            if(args.Length!=2||!args[0].StartsWith("--")||!Path.IsPathRooted(args[1]))
                throw new ArgumentException("Use --check, --install or --uninstall and the full game directory path.");
            var report=Engine.Run(args[1],args[0].Substring(2),delegate(string msg,int n){Console.WriteLine(n+"%  "+msg);});
            Console.WriteLine(report);return 0;
        }catch(Exception e){Console.Error.WriteLine(e.Message);return 1;}
    }
}
