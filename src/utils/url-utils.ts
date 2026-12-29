import { hexoSlugize } from "./hexo-slug";

export function pathsEqual(path1: string, path2: string) {
	const normalizedPath1 = path1.replace(/^\/|\/$/g, "").toLowerCase();
	const normalizedPath2 = path2.replace(/^\/|\/$/g, "").toLowerCase();
	return normalizedPath1 === normalizedPath2;
}

function joinUrl(...parts: string[]): string {
	const joined = parts.join("/");
	return joined.replace(/\/+/g, "/");
}

export function formatPostDatePath(published: Date | string): string {
	const date = typeof published === "string" ? new Date(published) : published;
	const iso = Number.isNaN(date.getTime())
		? String(published).slice(0, 10)
		: date.toISOString().slice(0, 10);
	return iso.replace(/-/g, "/");
}

export function getPostUrlBySlug(slug: string, published: Date | string): string {
	return url(`/${formatPostDatePath(published)}/${slug}/`);
}

export function getTagSlug(tag: string): string {
	return hexoSlugize(tag.trim());
}

export function getTagUrl(tag: string): string {
	if (!tag || !tag.trim()) return url("/tags/");
	return url(`/tags/${getTagSlug(tag)}/`);
}

export function getTagPageUrl(tag: string, page = 1): string {
	const base = `/tags/${getTagSlug(tag)}/`;
	return url(page > 1 ? `${base}page/${page}/` : base);
}

export function getCategorySlug(categories: string[]): string {
	return categories.map((c) => hexoSlugize(c.trim())).join("/");
}

export function getCategoryUrl(categories: string[]): string {
	if (!categories || categories.length === 0) return url("/categories/");
	return url(`/categories/${getCategorySlug(categories)}/`);
}

export function getCategoryPageUrl(categories: string[], page = 1): string {
	if (!categories || categories.length === 0) return url("/categories/");
	const base = `/categories/${getCategorySlug(categories)}/`;
	return url(page > 1 ? `${base}page/${page}/` : base);
}

export function getDir(path: string): string {
	const lastSlashIndex = path.lastIndexOf("/");
	if (lastSlashIndex < 0) {
		return "/";
	}
	return path.substring(0, lastSlashIndex + 1);
}

export function url(path: string) {
	return joinUrl("", import.meta.env.BASE_URL, path);
}
