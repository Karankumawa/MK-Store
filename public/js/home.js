document.addEventListener('DOMContentLoaded', () => {
    hydrateDeferredSlides();
    fetchFeaturedProducts();
    initSliderControls();
    initFlashTimer();
});

// Lazy-hydrate offscreen Hero slides after DOM is ready so Slide 1 LCP paints fastest
function hydrateDeferredSlides() {
    document.querySelectorAll('.slide[data-bg]').forEach(slide => {
        const bgUrl = slide.getAttribute('data-bg');
        if (bgUrl) {
            slide.style.backgroundImage = `url('${bgUrl}')`;
            slide.removeAttribute('data-bg');
        }
    });
}

// Live Flash Sale Countdown Timer (persisted deadline across page reloads)
function initFlashTimer() {
    const hEl = document.getElementById('flash-h');
    const mEl = document.getElementById('flash-m');
    const sEl = document.getElementById('flash-s');
    if (!hEl || !mEl || !sEl) return;

    const CYCLE_MS = (4 * 3600 + 38 * 60 + 42) * 1000;
    const STORAGE_KEY = 'mkstore_flash_deadline';
    let deadline = 0;
    try {
        deadline = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);
        if (!deadline || deadline <= Date.now()) {
            deadline = Date.now() + CYCLE_MS;
            localStorage.setItem(STORAGE_KEY, String(deadline));
        }
    } catch (e) {
        deadline = Date.now() + CYCLE_MS;
    }

    const tick = () => {
        let remainingMs = deadline - Date.now();
        if (remainingMs <= 0) {
            deadline = Date.now() + CYCLE_MS;
            remainingMs = CYCLE_MS;
            try { localStorage.setItem(STORAGE_KEY, String(deadline)); } catch (e) {}
        }
        const secondsLeft = Math.floor(remainingMs / 1000);
        const h = Math.floor(secondsLeft / 3600);
        const m = Math.floor((secondsLeft % 3600) / 60);
        const s = secondsLeft % 60;
        hEl.textContent = String(h).padStart(2, '0');
        mEl.textContent = String(m).padStart(2, '0');
        sEl.textContent = String(s).padStart(2, '0');
    };
    tick();
    setInterval(tick, 1000);
}

let slideIndex = 0;

function renderHomeSkeletons(count = 4) {
    return Array.from({ length: count }, () => `
        <div class="mk-skeleton-card">
            <div class="mk-skeleton-box mk-skeleton-img"></div>
            <div class="mk-skeleton-box mk-skeleton-line-sm"></div>
            <div class="mk-skeleton-box mk-skeleton-line-lg"></div>
            <div class="mk-skeleton-box mk-skeleton-line-md"></div>
        </div>
    `).join('');
}

function renderFeaturedCards(grid, products) {
    // Select balanced, top-rated items deterministically across categories (no random flicker)
    const targetedCategories = ['electronics', 'grocery', 'groceries', 'mobiles', 'fashion', 'appliances', 'home'];
    let featured = products.filter(p =>
        p.category && targetedCategories.some(t => p.category.toLowerCase().includes(t))
    );
    if (featured.length < 8) {
        const others = products.filter(p => !featured.includes(p));
        featured = [...featured, ...others];
    }

    // Pick top-rated showcase spanning categories cleanly
    featured = [...featured]
        .sort((a, b) => Number(b.rating || 4.5) - Number(a.rating || 4.5))
        .slice(0, 8);

    window.homeFeaturedProducts = featured;

    if (featured.length === 0) {
        grid.innerHTML = '<div class="no-products">No deals active right now.</div>';
        return;
    }

    grid.innerHTML = featured.map(product => {
        const origImg = product.image || 'assets/placeholder.png';
        const imageSrc = window.mkOptimizeImg ? window.mkOptimizeImg(origImg) : origImg;
        const rating = Number(product.rating || 4.5);

        let badgeHtml = '';
        if (product.price > 50 && product.price < 100) {
            badgeHtml = '<span class="badge sale" style="position:absolute; top:1rem; left:1rem;">Sale</span>';
        } else if (rating >= 4.7) {
            badgeHtml = '<span class="badge new" style="position:absolute; top:1rem; left:1rem;">Top Rated</span>';
        }

        let starsHtml = '';
        for (let i = 1; i <= 5; i++) {
            if (i <= rating) starsHtml += '<i class="fa fa-star"></i>';
            else if (i - 0.5 <= rating) starsHtml += '<i class="fa fa-star-half-stroke"></i>';
            else starsHtml += '<i class="fa-regular fa-star"></i>';
        }

        const itemId = product._id || product.id;

        return `
        <div class="product" onclick="window.location.href = 'product.html?id=${itemId}'">
            <div class="product-image-wrapper">
                ${badgeHtml}
                <img src="${imageSrc}" alt="${product.name}" loading="lazy" decoding="async" onerror="if(window.mkHandleImgError){mkHandleImgError(this,'${origImg}')}else{this.src='assets/placeholder.png'}">
                <div class="product-actions">
                     <button class="action-btn" title="View Details" onclick="event.stopPropagation(); window.location.href='product.html?id=${itemId}'">
                        <i class="fa-regular fa-eye"></i>
                     </button>
                </div>
            </div>
            <div class="product-info">
                <div class="product-category">${product.category || 'General'}</div>
                <h3 class="product-title">${product.name}</h3>
                <div class="rating-stars">
                    ${starsHtml} <span class="rating-text">(${rating.toFixed(1)})</span>
                </div>
                <div class="price-row">
                    <div class="product-price">$${product.price ? Number(product.price).toFixed(2) : '0.00'}</div>
                    <button class="add-btn" id="home-add-${itemId}" onclick="event.stopPropagation(); addToCartHome('${itemId}')">
                         Add
                    </button>
                </div>
            </div>
        </div>
        `;
    }).join('');
}

async function fetchFeaturedProducts() {
    startCarousel();

    const grid = document.getElementById('home-products-grid');
    if (!grid) return;

    // Instant paint from warm sessionStorage catalog cache if fresh
    let paintedFromCache = false;
    try {
        const cachedRaw = sessionStorage.getItem('mkstore_catalog_cache');
        if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw);
            if (parsed && parsed.expiry > Date.now() && Array.isArray(parsed.data) && parsed.data.length > 0) {
                renderFeaturedCards(grid, parsed.data);
                paintedFromCache = true;
            }
        }
    } catch (e) {}

    if (!paintedFromCache) {
        grid.innerHTML = renderHomeSkeletons(4);
    } else {
        return; // Cache is warm and fresh; avoid duplicate fetch on navigation
    }

    try {
        const res = await fetch('/api/products');
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        const products = await res.json();

        try {
            sessionStorage.setItem('mkstore_catalog_cache', JSON.stringify({
                expiry: Date.now() + 120000,
                data: products
            }));
        } catch (e) {}

        renderFeaturedCards(grid, products);
    } catch (err) {
        console.error(err);
        if (!paintedFromCache) {
            grid.innerHTML = '<div class="error-text">Failed to load deals. <button class="btn" style="margin-top:10px;" onclick="fetchFeaturedProducts()">Retry</button></div>';
        }
    }
}

let _carouselTimer = null;
function startCarousel() {
    const slides = document.querySelectorAll('.slide');
    if (slides.length === 0) return;

    if (_carouselTimer) clearInterval(_carouselTimer);
    _carouselTimer = setInterval(() => {
        moveSlide(1, false);
    }, 4500);
}

function moveSlide(n, resetTimer = true) {
    const slides = document.querySelectorAll('.slide');
    if (!slides.length) return;

    slides[slideIndex].classList.remove('active');
    slideIndex = (slideIndex + n + slides.length) % slides.length;
    slides[slideIndex].classList.add('active');

    if (resetTimer) startCarousel();
}
window.moveSlide = moveSlide;

// Add to Cart from Home Page (Restricted to logged-in users; prompts modal for guests)
function addToCartHome(productId) {
    const product = (window.homeFeaturedProducts || []).find(p => (p._id || p.id) === productId);
    if (!product) return;

    // Use global isolated UserCart manager
    if (window.UserCart) {
        const added = window.UserCart.addItem(product, 1);
        if (!added) return; // Prompted guest modal
    } else {
        // Fallback
        alert('Please log in to add items to cart.');
        window.location.href = 'login.html';
        return;
    }

    // Button visual feedback
    const btn = document.getElementById(`home-add-${productId}`);
    if (btn) {
        const originalText = btn.innerHTML;
        btn.innerHTML = '<i class="fa fa-check"></i> Added';
        btn.style.background = '#16a34a';
        btn.style.borderColor = '#16a34a';
        setTimeout(() => {
            btn.innerHTML = originalText;
            btn.style.background = '';
            btn.style.borderColor = '';
        }, 1200);
    }
}

function showNotificationHome(message) {
    const existing = document.querySelector('.toast-notification');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'toast-notification';
    toast.innerHTML = message;

    Object.assign(toast.style, {
        position: 'fixed',
        bottom: '24px',
        left: '50%',
        transform: 'translateX(-50%) translateY(20px)',
        backgroundColor: '#1e293b',
        color: '#ffffff',
        padding: '12px 24px',
        borderRadius: '12px',
        boxShadow: '0 10px 25px rgba(0,0,0,0.25)',
        zIndex: '10000',
        fontSize: '0.95rem',
        fontWeight: '500',
        opacity: '0',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
    });

    document.body.appendChild(toast);

    requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateX(-50%) translateY(0)';
    });

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(-50%) translateY(20px)';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

function initSliderControls() {
    const slider = document.getElementById('home-products-grid');
    const prevBtn = document.getElementById('home-prev-btn');
    const nextBtn = document.getElementById('home-next-btn');

    if (slider && prevBtn && nextBtn) {
        prevBtn.addEventListener('click', () => {
            slider.scrollBy({ left: -320, behavior: 'smooth' });
        });

        nextBtn.addEventListener('click', () => {
            slider.scrollBy({ left: 320, behavior: 'smooth' });
        });
    }
}

window.addToCartHome = addToCartHome;
window.moveSlide = moveSlide;
