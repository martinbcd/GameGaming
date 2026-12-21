import haxe.io.Bytes;
import hxd.fmt.pak.Data;

/**
	Packs each <dir> <out.pak> pair in Heaps' pak format (haxe pak.hxml).
	Heaps' own hxd.fmt.pak.Build needs HashLink; its Writer/Reader run on --interp.
**/
class MakePak {
	static function main() {
		final args = Sys.args();
		for (i in 0...args.length >> 1)
			make(args[i * 2], args[i * 2 + 1]);
	}

	static function make(dir:String, out:String) {
		final blobs:Array<Bytes> = [];
		var pos = 0;
		function add(path:String, name:String):File {
			final f = new File();
			f.name = name;
			if (sys.FileSystem.isDirectory(path)) {
				f.isDirectory = true;
				final names = sys.FileSystem.readDirectory(path);
				names.sort(Reflect.compare);
				f.content = [for (n in names) add('$path/$n', n)];
			} else {
				final b = sys.io.File.getBytes(path);
				f.dataPosition = pos;
				f.dataSize = b.length;
				f.checksum = haxe.crypto.Adler32.make(b);
				blobs.push(b);
				pos += b.length;
			}
			return f;
		}
		final pak = new Data();
		pak.version = 0;
		pak.root = add(dir, "");
		final o = sys.io.File.write(out);
		new hxd.fmt.pak.Writer(o).write(pak, null, blobs);
		o.close();

		// self-check: every file reads back byte for byte
		final bytes = sys.io.File.getBytes(out);
		final read = new hxd.fmt.pak.Reader(new haxe.io.BytesInput(bytes)).readHeader();
		var i = 0, count = 0;
		function verify(f:File) {
			if (f.isDirectory) {
				for (c in f.content)
					verify(c);
				return;
			}
			final got = bytes.sub(read.headerSize + Std.int(f.dataPosition), f.dataSize);
			if (got.compare(blobs[i++]) != 0)
				throw "pak self-check failed at " + f.name;
			count++;
		}
		verify(read.root);
		if (count != blobs.length)
			throw "pak self-check: file count";
		Sys.println('$out: $count files, ${bytes.length} bytes');
	}
}
