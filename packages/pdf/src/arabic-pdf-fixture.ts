// Small PDF with independent glyph mappings. The PDF content uses ASCII so offsets are byte counts.
export function arabicGlyphPdf(): Uint8Array {
	const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap
/CMapName /TestUnicode def /CMapType 2 def
1 begincodespacerange <00> <FF> endcodespacerange
3 beginbfchar <41> <06440627> <42> <06440645> <43> <0644062D> endbfchar
endcmap CMapName currentdict /CMap defineresource pop end end`;
	const content = `BT /F1 12 Tf 40 730 Td (ABC) Tj
/Span << /MCID 0 /ActualText <FEFF06440627> >> BDC
(A) Tj /Span /Named BDC (B) Tj EMC EMC
/Span /Named BDC (C) Tj EMC
[(A) -300 (B)] TJ 18 TL (C) ' 2 1 (ABC) " ET`;
	const stream = (body: string) => `<< /Length ${body.length} >>\nstream\n${body}\nendstream`;
	const objects = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> /Properties << /Named << /MCID 1 /ActualText <FEFF0644062D> >> >> >> /Contents 5 0 R >>",
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /ToUnicode 6 0 R >>",
		stream(content),
		stream(cmap),
	];
	let pdf = "%PDF-1.7\n";
	const offsets = objects.map((object, index) => {
		const offset = pdf.length;
		pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
		return offset;
	});
	const xref = pdf.length;
	pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
	for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
	pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
	return new TextEncoder().encode(pdf);
}
