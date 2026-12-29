// Mirrors hexo-util's slugize() with filename_case=0 (case preserved):
// - escape diacritics (NFKD + strip combining marks)
// - remove control characters
// - replace runs of special chars / whitespace / underscores with "-"
// - collapse repeated "-" and trim leading/trailing "-"
const rControl = /[\u0000-\u001f]/g;
const rSpecial = /[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'<>,.?/]+/g;

export function hexoSlugize(str: string): string {
	return str
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(rControl, "")
		.replace(rSpecial, "-")
		.replace(/-{2,}/g, "-")
		.replace(/^-+|-+$/g, "");
}
