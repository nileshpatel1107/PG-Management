using System.Buffers.Binary;
using System.IO.Compression;

namespace PGMS.Api.Controllers;

// The browser redraws JPEG/PNG inputs to a bounded, non-interlaced RGB(A) PNG.
// Never serve uploaded files from a public folder or trust their original MIME type.
internal static class PaymentImage
{
    public static void Validate(byte[] image)
    {
        static ArgumentException Invalid() => new("Choose a valid PNG or JPEG image up to 2 MB.");
        if (image.Length is < 57 or > 2097152 ||
            !image.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }) ||
            !image.AsSpan(12, 4).SequenceEqual("IHDR"u8) || image[24] != 8 ||
            image[25] is not (2 or 6) || image[26] != 0 || image[27] != 0 || image[28] != 0)
            throw Invalid();
        int Read(int offset) => BinaryPrimitives.ReadInt32BigEndian(image.AsSpan(offset, 4));
        int width = Read(16), height = Read(20);
        if (width is < 1 or > 2048 || height is < 1 or > 2048 || Read(8) != 13) throw Invalid();
        using var bytes = new MemoryStream();
        var pos = 33;
        while (pos <= image.Length - 12)
        {
            var length = Read(pos);
            if (length < 0 || length > image.Length - pos - 12) throw Invalid();
            var type = image.AsSpan(pos + 4, 4);
            if (type.SequenceEqual("IEND"u8)) break;
            if (type.SequenceEqual("IDAT"u8)) bytes.Write(image, pos + 8, length);
            else if (type[0] < 'a') throw Invalid();
            pos += length + 12;
        }
        if (pos != image.Length - 12 || Read(pos) != 0 || bytes.Length == 0 ||
            !image.AsSpan(pos+4, 4).SequenceEqual("IEND"u8)) throw Invalid();
        bytes.Position = 0;
        try
        {
            using var z = new ZLibStream(bytes, CompressionMode.Decompress);
            var line = new byte[1 + width * (image[25] == 6 ? 4 : 3)];
            for (int y = 0; y < height; y++)
            {
                z.ReadExactly(line);
                if (line[0] > 4) throw Invalid();
            }
            if (z.ReadByte() != -1) throw Invalid();
        }
        catch (Exception e) when (e is InvalidDataException or EndOfStreamException) { throw Invalid(); }
    }
}
