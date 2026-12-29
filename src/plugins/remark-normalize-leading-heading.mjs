import { toString } from "mdast-util-to-string";

/**
 * Posts migrated from Hexo often start with an H1 that repeats the frontmatter
 * title, while Fuwari already renders the title above the article. Remove the
 * duplicate H1 (or demote a differing H1 to H2) so the page has one title and
 * the TOC starts at the first real section heading.
 */
export function remarkNormalizeLeadingHeading() {
	return (tree, { data }) => {
		const title = String(data.astro?.frontmatter?.title ?? "").trim();
		const firstContentIndex = tree.children.findIndex(
			(node) => !(node.type === "text" && !node.value.trim()),
		);
		if (firstContentIndex === -1) return;

		const first = tree.children[firstContentIndex];
		if (first.type !== "heading" || first.depth !== 1) return;

		if (toString(first).trim() === title) {
			tree.children.splice(firstContentIndex, 1);
		} else {
			first.depth = 2;
		}
	};
}
