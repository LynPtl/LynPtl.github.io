import type { APIRoute } from "astro";
import {
	getCategoryList,
	getPostSlug,
	getSortedPosts,
	getTagList,
} from "@utils/content-utils";
import { getPostUrlBySlug, url } from "@utils/url-utils";

function escapeXml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&apos;");
}

export const GET: APIRoute = async () => {
	const site = import.meta.env.SITE || "https://lynptl.github.io/";
	const posts = await getSortedPosts();
	const tags = await getTagList();
	const categories = await getCategoryList();

	const paths = new Set<string>([
		url("/"),
		url("/tags/"),
		url("/categories/"),
		url("/links/"),
	]);

	for (const post of posts) {
		paths.add(getPostUrlBySlug(getPostSlug(post), post.data.published));
	}
	for (const tag of tags) {
		paths.add(tag.url);
	}
	for (const category of categories) {
		paths.add(category.url);
	}

	const urls = [...paths]
		.map((path) => escapeXml(new URL(path, site).href))
		.map((loc) => `  <url><loc>${loc}</loc></url>`)
		.join("\n");

	const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

	return new Response(xml, {
		headers: {
			"Content-Type": "application/xml; charset=utf-8",
		},
	});
};
