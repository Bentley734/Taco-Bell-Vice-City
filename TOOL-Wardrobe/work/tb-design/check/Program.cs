using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Windows.Media;
using System.Windows.Media.Imaging;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        var check = Path.GetFullPath("../../..", AppContext.BaseDirectory);
        var wardrobe = Path.GetFullPath("../../..", check);
        var design = Path.GetFullPath("..", check);
        var models = Path.Combine(wardrobe, "work", "WorldModels");
        var sample = args.Length == 1 && args[0] == "--test";
        var src = sample ? Path.Combine(design, "qa", "proof")
            : args.Length == 0 ? Path.Combine(wardrobe, "World Artwork", "Taco Bell - Counter Screens")
            : Path.GetFullPath(args.Single());
        var dst = sample ? Path.Combine(check, "test") : Path.Combine(design, "renders");
        var links = File.ReadAllLines(Path.Combine(wardrobe, "work", "menumodel", "taco.tsv"));
        if (links.Length != 6) throw new InvalidDataException("Expected six cached screen links.");
        var images = Enumerable.Range(1, 6)
            .Select(n => Directory.EnumerateFiles(src, $"{n:00}*.png").Single()).ToArray();
        Directory.CreateDirectory(dst);
        const BindingFlags instance = BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance;
        var editor = Assembly.LoadFrom(Path.Combine(wardrobe, "Editor", "App", "Threadline.dll"));
        Type EditorType(string name) => editor.GetType("Atelier." + name, true)!;
        object New(string name, params object[] values) =>
            Activator.CreateInstance(EditorType(name), instance, null, values, null)!;
        var pixels = EditorType("Pixels");
        var mesh = EditorType("WorldGeometry");
        const int w = 1024, h = 576;
        const float scale = w * .98f / (h * 1.28f * .79f);
        for (int i = 0; i < links.Length; ++i)
        {
            var row = links[i].Split('\t');
            if (row[3] != $"le_screen_b_fastfood_menu_taco_bomb_{i+1:00}a" || row[5] != "emissivetex")
                throw new InvalidDataException("Unexpected screen order or material.");
            var ready = Path.Combine(models, "cache", row[4].Replace(".rpf@", "-"), "ready.txt");
            var relative = File.ReadAllText(ready).Trim();
            var path = Path.GetFullPath(relative, models);
            if (!path.StartsWith(models + @"\cache\", StringComparison.OrdinalIgnoreCase)
                || !path.Contains(row[3]) || Path.GetFileName(path) != "model.glb" || !File.Exists(path))
                throw new InvalidDataException("Missing or mismatched cached screen: " + path);
            var link = New("WorldLink", row[2], row[3], row[4], row[5], relative);
            // Call the cache-only constructor directly, bypassing the export path entirely.
            var scene = New("WorldGeometry", path, link, CancellationToken.None);
            object Field(string name) => mesh.GetField(name, instance)!.GetValue(scene)!;
            var camera = New("Camera", Field("Front"), Field("Tilt"), scale, 0f, 0f);
            var image = (BitmapSource)pixels.GetMethod("Load")!.Invoke(null, new object[]{images[i], 4096})!;
            if (image.PixelWidth != 1024 || image.PixelHeight != 512)
                throw new InvalidDataException("Expected a 1024x512 PNG: " + images[i]);
            var frame = (BitmapSource)mesh.GetMethod("Render", instance)!.Invoke(scene,
                new object?[]{ camera, image, true, false, w, h, CancellationToken.None, null })!;
            int[] buffer = new int[w*h];
            frame.CopyPixels(buffer, w*4, 0);
            int left=w, right=-1, top=h, bottom=-1, opaque=0;
            for (int k=0; k<buffer.Length; k++)
            {
                if (buffer[k]==0) { buffer[k]=unchecked((int)0xff14121a); continue; }
                ++opaque;
                left=Math.Min(left,k%w);
                right=Math.Max(right,k%w);
                top=Math.Min(top,k/w);
                bottom=Math.Max(bottom,k/w);
            }
            var width=right-left+1;
            var height=bottom-top+1;
            Console.WriteLine($"{i+1}.png  {row[3]}  {row[1]}  {width}x{height} at {left},{top}  {opaque} pixels  {Path.GetFileName(images[i])}");
            if (width < 1001 || width > 1007 || height < 560 || height > 568
                || Math.Abs(left+right-w+1)>2 || Math.Abs(top+bottom-h+1)>2 || opaque < width*height*.99)
                throw new InvalidDataException("Unexpected projection, clipped screen or empty model.");
            var proof = BitmapSource.Create(w,h,96,96,PixelFormats.Pbgra32,null,buffer,w*4);
            pixels.GetMethod("Save")!.Invoke(null, new object[]{proof, Path.Combine(dst, $"{i+1}.png")});
        }
        Console.WriteLine(dst);
    }
}
