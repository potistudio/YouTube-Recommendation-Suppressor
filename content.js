(() => {
	'use strict';

	const LIMIT = 10;
	const HIDE_CLASS = 'yt-limit-hide';
	const STYLE_ID = 'yt-limit-style';

	// Gather every matching container so each section can be limited independently.
	function collectContainers(selectors) {
		const seen = new Set();
		const containers = [];
		selectors.forEach((selector) => {
			document.querySelectorAll(selector).forEach((node) => {
				if (!(node instanceof HTMLElement) || seen.has(node)) return;
				seen.add(node);
				containers.push(node);
			});
		});
		return containers;
	}

	// Inject strong CSS to ensure hidden elements stay hidden against inline styles
	function ensureStyle() {
		if (document.getElementById(STYLE_ID)) return;
		const style = document.createElement('style');
		style.id = STYLE_ID;
		style.textContent = `
		.${HIDE_CLASS} { display: none !important; }
	`;
		document.documentElement.appendChild(style);
	}

	// Utility: should this node count as a recommendation card?
	function countsAsRec(node) {
		if (!(node instanceof HTMLElement)) return false;
		// Skip ads/promotions if they sneak in
		if (node.querySelector('ytd-ad-slot-renderer,ytd-promoted-sparkles-web-renderer,ytd-rich-section-renderer')) return false;
		return true;
	}

	/**
	 * Limits the number of visible items under a container.
	 * @param {HTMLElement} container - The container element to search within.
	 * @param {string[]} itemSelectors - An array of CSS selectors to identify items.
	 * @param {number} limit - The maximum number of items to show.
	 */
	function limitUnder(container, itemSelectors, limit) {
		if (!container) return;

		const nodes = container.querySelectorAll(itemSelectors.join(', '));
		let visibleCount = 0;
		nodes.forEach((node) => {
			if (!countsAsRec(node)) {
				// Not counted, but leave it visible (or hidden if YT hides it)
				return;
			}

			if (visibleCount >= limit) {
				node.classList.add(HIDE_CLASS);
				// Also collapse any spacer/margins
				node.style.margin = '0';
				node.style.padding = '0';
			} else {
				node.classList.remove(HIDE_CLASS);
				node.style.removeProperty('margin');
				node.style.removeProperty('padding');
			}

			visibleCount++;
		});
	}

	// Apply limits across common YT surfaces
	function applyLimits() {
		ensureStyle();

		// 1) Watch page: right sidebar recommendations
		// Typical selectors:
		// - #secondary #items > ytd-compact-video-renderer
		// - also radio/playlist/movie renderers
		// const watchSidebarContainer =
		// 	document.querySelector('#secondary #items') ||
		// 	document.querySelector('ytd-watch-flexy #secondary #items');
		// if (watchSidebarContainer) {
		// 	limitUnder(
		// 		watchSidebarContainer,
		// 		[
		// 			'ytd-compact-video-renderer',
		// 			'ytd-compact-radio-renderer',
		// 			'ytd-compact-playlist-renderer',
		// 			'ytd-compact-movie-renderer',
		// 			'ytd-compact-channel-renderer'
		// 		],
		// 		LIMIT
		// 	);
		// }

		// 2) Home page: rich grid
		// ytd-rich-grid-renderer > #contents contains rich items (sometimes nested in rows)
		const homeContainers = collectContainers([
			'ytd-rich-grid-renderer #contents',
			'ytd-rich-section-renderer #contents',
			'ytd-browse[page-subtype="home"] #contents'
		]);

		homeContainers.forEach((container) => {
			limitUnder(
				container,
				[
					'ytd-rich-item-renderer',
					// In case items are nested in rows
					'ytd-rich-grid-row ytd-rich-item-renderer'
				],
				LIMIT
			);
		});

		// 3) Browse/feeds shelves (occasionally used in other pages)
		// const shelfContainers = document.querySelectorAll('ytd-item-section-renderer #contents');
		// shelfContainers.forEach((container) => {
		// 	limitUnder(
		// 		container,
		// 		[
		// 			'ytd-compact-video-renderer',
		// 			'ytd-video-renderer',
		// 			'ytd-grid-video-renderer'
		// 		],
		// 		LIMIT
		// 	);
		// });
	}

	// Debounced scheduler to avoid thrashing
	let scheduled = false;
	function scheduleApply() {
		if (scheduled) return;
		scheduled = true;
		requestAnimationFrame(() => {
			scheduled = false;
			applyLimits();
		});
	}

	// Hook into YouTube SPA navigation events
	window.addEventListener('yt-navigate-finish', scheduleApply, true);
	window.addEventListener('yt-page-data-updated', scheduleApply, true);

	// MutationObserver to catch lazy loads/infinite scroll
	const observer = new MutationObserver((mutations) => {
		for (const m of mutations) {
			if (m.addedNodes && m.addedNodes.length) {
				scheduleApply();
				break;
			}
		}
	});

	function tryObserve() {
		if (!document.body) return;
		observer.observe(document.body, {
			childList: true,
			subtree: true
		});
	}

	// Initial run
	document.addEventListener('DOMContentLoaded', () => {
		tryObserve();
		scheduleApply();
	});

	// Fallback if DOMContentLoaded already fired
	if (document.readyState === 'interactive' || document.readyState === 'complete') {
		tryObserve();
		scheduleApply();
	}
})();
