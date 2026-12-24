/** Text of a file a player saved: UTF-8, or UTF-16 with its mark (what `>` writes in Windows PowerShell 5). */
export function textOf(bytes: Buffer): string {
	if (bytes[0] === 0xff && bytes[1] === 0xfe)
		return bytes.subarray(2).toString("utf16le");
	return bytes.toString("utf8");
}
