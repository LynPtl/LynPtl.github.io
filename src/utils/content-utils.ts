import { type CollectionEntry, getCollection } from "astro:content";
import {
	getCategorySlug,
	getCategoryUrl,
	getPostUrlBySlug,
	getTagUrl,
} from "@utils/url-utils.ts";
import { hexoSlugize } from "@utils/hexo-slug.ts";

export type PostEntry = CollectionEntry<"posts">;

export function getPostSlug(entry: PostEntry): string {
	return entry.id.replace(/\.(md|mdx)$/i, "");
}

async function getRawSortedPosts(): Promise<PostEntry[]> {
	const allBlogPosts = await getCollection("posts", ({ data }) => {
		return import.meta.env.PROD ? data.draft !== true : true;
	});

	return allBlogPosts.sort((a, b) => {
		const diff = b.data.published.getTime() - a.data.published.getTime();
		if (diff !== 0) return diff;
		return a.slug.localeCompare(b.slug);
	});
}

export async function getSortedPosts(): Promise<PostEntry[]> {
	const sorted = await getRawSortedPosts();

	for (let i = 0; i < sorted.length; i++) {
		const current = sorted[i];
		const next = i > 0 ? sorted[i - 1] : undefined;
		const prev = i < sorted.length - 1 ? sorted[i + 1] : undefined;

		current.data.nextSlug = next ? getPostSlug(next) : "";
		current.data.nextTitle = next ? next.data.title : "";
		current.data.nextUrl = next
			? getPostUrlBySlug(getPostSlug(next), next.data.published)
			: "";

		current.data.prevSlug = prev ? getPostSlug(prev) : "";
		current.data.prevTitle = prev ? prev.data.title : "";
		current.data.prevUrl = prev
			? getPostUrlBySlug(getPostSlug(prev), prev.data.published)
			: "";
	}

	return sorted;
}

export type PostForList = {
	slug: string;
	data: CollectionEntry<"posts">["data"];
};

export async function getSortedPostsList(): Promise<PostForList[]> {
	const sortedFullPosts = await getRawSortedPosts();
	return sortedFullPosts.map((post) => ({
		slug: getPostSlug(post),
		data: post.data,
	}));
}

export type Tag = {
	name: string;
	slug: string;
	url: string;
	count: number;
};

export async function getTagList(): Promise<Tag[]> {
	const allBlogPosts = await getRawSortedPosts();
	const countMap = new Map<string, number>();
	for (const post of allBlogPosts) {
		for (const rawTag of post.data.tags ?? []) {
			const tag = rawTag.trim();
			if (!tag) continue;
			countMap.set(tag, (countMap.get(tag) ?? 0) + 1);
		}
	}
	return [...countMap.entries()]
		.map(([name, count]) => ({
			name,
			slug: hexoSlugize(name),
			url: getTagUrl(name),
			count,
		}))
		.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
}

export type Category = {
	name: string;
	segments: string[];
	slug: string;
	url: string;
	count: number;
};

export async function getCategoryList(): Promise<Category[]> {
	const allBlogPosts = await getRawSortedPosts();
	const nodes = new Map<string, { segments: string[]; count: number }>();

	for (const post of allBlogPosts) {
		const categories = (post.data.categories ?? [])
			.map((c) => c.trim())
			.filter(Boolean);
		for (let i = 1; i <= categories.length; i++) {
			const segments = categories.slice(0, i);
			const key = segments.join("\u0000");
			const node = nodes.get(key) ?? { segments, count: 0 };
			node.count++;
			nodes.set(key, node);
		}
	}

	return [...nodes.values()]
		.map((node) => ({
			name: node.segments.join("/"),
			segments: node.segments,
			slug: getCategorySlug(node.segments),
			url: getCategoryUrl(node.segments),
			count: node.count,
		}))
		.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
}

export function getPostsByTag(posts: PostEntry[], tag: string): PostEntry[] {
	const target = tag.trim();
	return posts.filter((post) =>
		(post.data.tags ?? []).some((t) => t.trim() === target),
	);
}

export function postMatchesCategory(
	post: PostEntry,
	segments: string[],
): boolean {
	if (segments.length === 0) return false;
	const categories = (post.data.categories ?? []).map((c) => c.trim());
	if (categories.length < segments.length) return false;
	return segments.every((segment, i) => categories[i] === segment);
}

export function getPostsByCategory(
	posts: PostEntry[],
	segments: string[],
): PostEntry[] {
	return posts.filter((post) => postMatchesCategory(post, segments));
}
