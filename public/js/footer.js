document.addEventListener("DOMContentLoaded", function () {
    const footerPlaceholder = document.getElementById("footer-placeholder");
    if (!footerPlaceholder) return;

    const CACHE_KEY = "mkstore_footer_html_v2";
    const CACHE_TTL_MS = 10 * 60 * 1000;

    function mountFooter(html) {
        footerPlaceholder.innerHTML = html;
        footerPlaceholder.style.minHeight = "0";
        const animatedFooter = footerPlaceholder.querySelector("[data-animate]");
        if (animatedFooter && window.IntersectionObserver) {
            const io = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add("in-view");
                        io.unobserve(entry.target);
                    }
                });
            }, { root: null, rootMargin: "0px 0px -5% 0px", threshold: 0.1 });
            io.observe(animatedFooter);
        }
    }

    try {
        const cachedRaw = sessionStorage.getItem(CACHE_KEY);
        if (cachedRaw) {
            const cached = JSON.parse(cachedRaw);
            if (cached && cached.html && cached.expiry > Date.now()) {
                mountFooter(cached.html);
                return;
            }
        }
    } catch (e) {}

    fetch("/components/footer.html")
        .then(response => {
            if (!response.ok) throw new Error("Failed to load footer");
            return response.text();
        })
        .then(data => {
            mountFooter(data);
            try {
                sessionStorage.setItem(CACHE_KEY, JSON.stringify({
                    html: data,
                    expiry: Date.now() + CACHE_TTL_MS
                }));
            } catch (e) {}
        })
        .catch(error => console.error("Error loading footer:", error));
});
