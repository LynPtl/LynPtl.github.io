import type {
	ExpressiveCodeConfig,
	LicenseConfig,
	NavBarConfig,
	ProfileConfig,
	SiteConfig,
} from "./types/config";
import { LinkPreset } from "./types/config";

export const siteConfig: SiteConfig = {
	title: "LynPtl's Blog",
	subtitle: "Lyn Ptl",
	lang: "zh_CN",
	themeColor: {
		hue: 250,
		fixed: false,
	},
	banner: {
		enable: true,
		src: "/banner.webp",
		position: "center",
		credit: {
			enable: false,
			text: "",
			url: "",
		},
	},
	toc: {
		enable: true,
		depth: 3,
	},
	favicon: [
		{ src: "/favicon-32x32.png", sizes: "32x32" },
		{ src: "/favicon-16x16.png", sizes: "16x16" },
		{ src: "/apple-touch-icon.png", sizes: "180x180" },
		{ src: "/android-chrome-192x192.png", sizes: "192x192" },
		{ src: "/android-chrome-512x512.png", sizes: "512x512" },
		{ src: "/favicon.ico" },
	],
};

export const navBarConfig: NavBarConfig = {
	links: [
		LinkPreset.Home,
		{
			name: "标签",
			url: "/tags/",
		},
		{
			name: "分类",
			url: "/categories/",
		},
		{
			name: "归档",
			url: "/archives/",
		},
		{
			name: "友链",
			url: "/links/",
		},
		{
			name: "图床",
			url: "/image-bed.html",
		},
	],
};

export const profileConfig: ProfileConfig = {
	avatar: "/android-chrome-512x512.png",
	name: "Lyn Ptl",
	bio: "由于 Bug 过于可爱，我决定给它们建个博客，顺便混个 UNSW 文凭。",
	links: [
		{
			name: "GitHub",
			icon: "fa6-brands:github",
			url: "https://github.com/LynPtl",
		},
		{
			name: "E-Mail",
			icon: "fa6-solid:envelope",
			url: "mailto:ptlantern@gmail.com",
		},
		{
			name: "QQ",
			icon: "fa6-brands:qq",
			url: "tencent://message/?uin=2763909063",
		},
	],
};

export const licenseConfig: LicenseConfig = {
	enable: true,
	name: "CC BY-NC-SA 4.0",
	url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
};

export const expressiveCodeConfig: ExpressiveCodeConfig = {
	theme: "github-dark",
};

export const giscusConfig = {
	repo: "LynPtl/LynPtl.github.io",
	repoId: "R_kgDOP38XZQ",
	category: "Announcements",
	categoryId: "DIC_kwDOP38XZc4Cx1-H",
	mapping: "pathname",
	strict: "0",
	reactionsEnabled: "1",
	emitMetadata: "0",
	inputPosition: "bottom",
	lang: "zh-CN",
	loading: "lazy",
};
