// Shop functionality
document.addEventListener('DOMContentLoaded', function () {
    // API URL
    const PRODUCT_API = '/api/products';

    // Initialize variables
    let products = [];
    let filteredProducts = [];
    let currentPage = 1;
    const productsPerPage = 8;

    const categoryIcons = {
        'groceries': 'fa-basket-shopping',
        'mobiles': 'fa-mobile-screen-button',
        'fashion': 'fa-shirt',
        'electronics': 'fa-microchip',
        'home': 'fa-house',
        'appliances': 'fa-plug',
        'toys': 'fa-gamepad',
        'other': 'fa-box-open'
    };

    // DOM Elements
    const productGrid = document.querySelector('.product-grid');
    const filterOptions = document.querySelectorAll('.filter-option input');
    const sortSelect = document.getElementById('sort') || document.querySelector('.sort-wrapper select, .sort-options select');
    const filterToggle = document.querySelector('.filter-toggle');
    const filters = document.querySelector('.filters');
    const closeFilters = document.querySelector('.close-filters');
    const prevPageBtn = document.querySelector('.prev-page');
    const nextPageBtn = document.querySelector('.next-page');
    const pageNumbers = document.querySelector('.page-numbers');
    const paginationContainer = document.getElementById('pagination-container');

    // Initialize the shop
    async function initShop() {
        await fetchProducts();

        // Check for search OR category query in URL
        const urlParams = new URLSearchParams(window.location.search);
        const searchQuery = urlParams.get('search') || urlParams.get('q');
        const categoryQuery = urlParams.get('category') || window.pageCategory;

        if (searchQuery) {
            const safeSearch = window.mkEscapeHtml ? window.mkEscapeHtml(searchQuery) : searchQuery.replace(/[<>"'&]/g, '');
            document.title = `Search: ${safeSearch} — M.K. Store`;
            applySearchFilter(searchQuery);
            const header = document.querySelector('.shop-header h1');
            if (header) header.innerHTML = `Search Results: "${safeSearch}" <a href="shop.html" style="font-size:0.8rem; color:var(--brand); margin-left:10px;">(Clear)</a>`;
        } else if (categoryQuery) {
            const safeCat = window.mkEscapeHtml ? window.mkEscapeHtml(categoryQuery) : categoryQuery.replace(/[<>"'&]/g, '');
            document.title = `${safeCat} — M.K. Store`;
            applyCategoryFilter(categoryQuery);
            const header = document.querySelector('.shop-header h1');
            if (header) header.innerHTML = `Category: "${safeCat}" <a href="shop.html" style="font-size:0.8rem; color:var(--brand); margin-left:10px;">(Clear)</a>`;

            // Highlight active pill
            document.querySelectorAll('.cat-pill').forEach(pill => {
                pill.classList.remove('active');
                if (pill.dataset.cat && pill.dataset.cat.toLowerCase() === categoryQuery.toLowerCase()) {
                    pill.classList.add('active');
                }
            });
        } else {
            // No queries - Show all products
            displayProducts();
        }

        updateCartCount();
        setupEventListeners();
    }

    // Apply Search Filter
    function applySearchFilter(query) {
        const lowerQuery = query.toLowerCase();
        filteredProducts = products.filter(p =>
            (p.name && p.name.toLowerCase().includes(lowerQuery)) ||
            (p.category && p.category.toLowerCase().includes(lowerQuery)) ||
            (p.description && p.description.toLowerCase().includes(lowerQuery))
        );
        currentPage = 1;
        displayProducts();
    }

    // Apply Category Filter
    function applyCategoryFilter(cat) {
        const lowerCat = cat.toLowerCase();
        filteredProducts = products.filter(p =>
            p.category && p.category.toLowerCase().includes(lowerCat)
        );
        currentPage = 1;
        displayProducts();
    }

    // Fetch Products from API (with instant warm sessionStorage cache)
    async function fetchProducts() {
        if (!productGrid) return;

        try {
            const cachedRaw = sessionStorage.getItem('mkstore_catalog_cache');
            if (cachedRaw) {
                const parsed = JSON.parse(cachedRaw);
                if (parsed && parsed.expiry > Date.now() && Array.isArray(parsed.data) && parsed.data.length > 0) {
                    products = parsed.data;
                    filteredProducts = [...products];
                    return;
                }
            }
        } catch (e) {}

        productGrid.innerHTML = Array.from({ length: 4 }, () => `
            <div class="mk-skeleton-card">
                <div class="mk-skeleton-box mk-skeleton-img"></div>
                <div class="mk-skeleton-box mk-skeleton-line-sm"></div>
                <div class="mk-skeleton-box mk-skeleton-line-lg"></div>
                <div class="mk-skeleton-box mk-skeleton-line-md"></div>
            </div>
        `).join('');

        try {
            const res = await fetch(PRODUCT_API);
            if (!res.ok) throw new Error('Failed to fetch products');

            products = await res.json();
            filteredProducts = [...products];
            try {
                sessionStorage.setItem('mkstore_catalog_cache', JSON.stringify({
                    expiry: Date.now() + 120000,
                    data: products
                }));
            } catch (e) {}
        } catch (err) {
            console.error(err);
            productGrid.innerHTML = '<p class="error-text">Error loading products. Please try again later.</p>';
        }
    }

    // Setup event listeners
    function setupEventListeners() {
        // Filter toggle for mobile
        if (filterToggle) {
            filterToggle.addEventListener('click', () => {
                filters.classList.add('active');
            });
        }

        if (closeFilters) {
            closeFilters.addEventListener('click', () => {
                filters.classList.remove('active');
            });
        }

        // Filter change events - Support both shop.html (chips) and category pages (options)
        const allFilterInputs = document.querySelectorAll('.filter-chips input, .filter-option input');
        allFilterInputs.forEach(option => {
            option.addEventListener('change', applyFilters);
        });

        // Sort change event
        if (sortSelect) {
            sortSelect.addEventListener('change', applySorting);
        }

        // Pagination events
        if (prevPageBtn) {
            prevPageBtn.addEventListener('click', () => {
                if (currentPage > 1) {
                    currentPage--;
                    displayProducts();
                }
            });
        }

        if (nextPageBtn) {
            nextPageBtn.addEventListener('click', () => {
                const totalPages = Math.ceil(filteredProducts.length / productsPerPage);
                if (currentPage < totalPages) {
                    currentPage++;
                    displayProducts();
                }
            });
        }
    }

    // Apply filters
    function applyFilters() {
        let selectedCategories = [];

        // Check URL param OR page context
        const urlParams = new URLSearchParams(window.location.search);
        const currentCategory = urlParams.get('category') || window.pageCategory;
        if (currentCategory) selectedCategories.push(currentCategory);

        // Get selected price and rating from either input type
        const selectedPriceRange = document.querySelector('input[name="price"]:checked')?.value;
        const selectedRating = document.querySelector('input[name="rating"]:checked')?.value;

        filteredProducts = products.filter(product => {
            // Category filter
            if (selectedCategories.length > 0) {
                const productCat = (product.category || '').toLowerCase();
                const matches = selectedCategories.some(cat => productCat.includes(cat.toLowerCase()));
                if (!matches) return false;
            }

            // Price range filter
            if (selectedPriceRange) {
                // Handle "100+" or "6+" format
                if (selectedPriceRange.includes('+')) {
                    const min = parseFloat(selectedPriceRange.replace('+', ''));
                    if (product.price < min) return false;
                } else {
                    const [min, max] = selectedPriceRange.split('-').map(Number);
                    if (product.price < min || product.price > max) {
                        return false;
                    }
                }
            }

            // Rating filter
            const rating = product.rating || 0;
            if (selectedRating && rating < Number(selectedRating.replace('+', ''))) {
                return false;
            }

            return true;
        });

        // Preserve active sort selection whenever filters change
        if (sortSelect && sortSelect.value !== 'featured' && sortSelect.value !== 'default') {
            sortFilteredList(sortSelect.value);
        }

        currentPage = 1;
        displayProducts();
    }

    function sortFilteredList(sortValue) {
        filteredProducts.sort((a, b) => {
            switch (sortValue) {
                case 'price-low':
                    return Number(a.price) - Number(b.price);
                case 'price-high':
                    return Number(b.price) - Number(a.price);
                case 'rating':
                    return Number(b.rating || 0) - Number(a.rating || 0);
                default:
                    return 0;
            }
        });
    }

    // Apply sorting
    function applySorting() {
        const sortValue = sortSelect ? sortSelect.value : 'featured';
        if (sortValue === 'featured' || sortValue === 'default') {
            applyFilters();
            return;
        }
        sortFilteredList(sortValue);
        currentPage = 1;
        displayProducts();
    }

    window.resetShopFilters = function () {
        document.querySelectorAll('input[name="price"]:checked, input[name="rating"]:checked').forEach(inp => {
            inp.checked = false;
        });
        if (sortSelect) sortSelect.value = 'featured';
        const url = new URL(window.location.href);
        if (url.searchParams.has('category') || url.searchParams.has('search') || url.searchParams.has('q')) {
            window.location.href = 'shop.html';
            return;
        }
        filteredProducts = [...products];
        currentPage = 1;
        displayProducts();
    };

    function generateStars(rating) {
        let starsHtml = '';
        for (let i = 1; i <= 5; i++) {
            if (i <= rating) {
                starsHtml += '<i class="fa fa-star"></i>';
            } else if (i - 0.5 <= rating) {
                starsHtml += '<i class="fa fa-star-half-stroke"></i>';
            } else {
                starsHtml += '<i class="fa-regular fa-star"></i>';
            }
        }
        return starsHtml;
    }

    // Display products
    function displayProducts() {
        if (!productGrid) return;

        // Determine if we are in "Default View" (No search, no category filter selected, first page)
        const urlParams = new URLSearchParams(window.location.search);
        const searchQuery = urlParams.get('search') || urlParams.get('q');
        // Note: filteredProducts might be filtered by sidebar options even if URL is clean
        // We check if we are filtering.

        // Simple heuristic: If filteredProducts.length === products.length, we are likely in default view.
        // BUT, we want to allow sidebar filtering to trigger Grid View.
        // So we check our internal state variables or URL.
        const activeCategory = urlParams.get('category') || window.pageCategory;
        const isFiltering = searchQuery || activeCategory ||
            document.querySelector('input[name="price"]:checked') ||
            document.querySelector('input[name="rating"]:checked') ||
            (sortSelect && sortSelect.value !== 'featured' && sortSelect.value !== 'default');

        const subtitleEl = document.querySelector('.shop-header .text-muted');
        if (subtitleEl) {
            const countShown = isFiltering ? filteredProducts.length : products.length;
            subtitleEl.textContent = `Showing ${countShown} verified product${countShown === 1 ? '' : 's'} with express dispatch`;
        }

        if (!isFiltering && currentPage === 1) {
            displayCategorySliders();
        } else {
            displayGridView();
        }
    }

    function displayCategorySliders() {
        productGrid.innerHTML = '';
        productGrid.classList.add('view-mode-slider');
        // Hide pagination in slider view
        if (pageNumbers) pageNumbers.parentElement.style.display = 'none';

        if (products.length === 0) {
            productGrid.innerHTML = '<p class="no-products">No products found.</p>';
            return;
        }

        // Group products by category
        const categories = {};
        products.forEach(p => {
            const cat = p.category || 'Other';
            if (!categories[cat]) categories[cat] = [];
            categories[cat].push(p);
        });

        // Sort categories if needed, or just iterate properties
        Object.keys(categories).sort().forEach((catName, index) => {
            const catProducts = categories[catName];
            if (catProducts.length === 0) return;

            const section = document.createElement('div');
            section.className = `category-section ${index % 2 === 1 ? 'alt-bg' : ''}`;

            const iconClass = categoryIcons[catName.toLowerCase()] || categoryIcons['other'];
            const productCardsHtml = catProducts.map(product => createProductCardHtml(product)).join('');

            section.innerHTML = `
                <div class="category-title-row">
                    <h2 class="category-title">
                        <i class="fa-solid ${iconClass}"></i>
                        ${catName}
                        <span class="product-count">${catProducts.length} Item${catProducts.length !== 1 ? 's' : ''}</span>
                    </h2>
                    <a href="shop.html?category=${encodeURIComponent(catName)}" class="view-all-link">View All</a>
                </div>
                <div class="slider-wrapper">
                    <button class="slider-btn prev-btn prev" aria-label="Previous">
                        <i class="fa-solid fa-chevron-left"></i>
                    </button>
                    <div class="product-slider">
                        ${productCardsHtml}
                    </div>
                    <button class="slider-btn next-btn next" aria-label="Next">
                        <i class="fa-solid fa-chevron-right"></i>
                    </button>
                </div>
            `;
            productGrid.appendChild(section);
        });

        attachAddToCartListeners();
        initializeSliders();
    }

    function initializeSliders() {
        const sections = document.querySelectorAll('.category-section');
        sections.forEach(section => {
            const slider = section.querySelector('.product-slider');
            const prevBtn = section.querySelector('.slider-btn.prev');
            const nextBtn = section.querySelector('.slider-btn.next');

            if (!slider || !prevBtn || !nextBtn) return;

            prevBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                slider.scrollBy({ left: -slider.clientWidth, behavior: 'smooth' });
            });

            nextBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                slider.scrollBy({ left: slider.clientWidth, behavior: 'smooth' });
            });
        });
    }

    function displayGridView() {
        productGrid.classList.remove('view-mode-slider');
        // Show pagination
        if (pageNumbers) pageNumbers.parentElement.style.display = 'flex';

        const start = (currentPage - 1) * productsPerPage;
        const end = start + productsPerPage;
        const productsToShow = filteredProducts.slice(start, end);

        productGrid.innerHTML = '';

        if (productsToShow.length === 0) {
            productGrid.innerHTML = `
                <div style="grid-column:1/-1; text-align:center; padding:3.5rem 1.5rem; background:#fff; border:1px solid #e2e8f0; border-radius:20px;">
                    <i class="fa-solid fa-box-open" style="font-size:2.5rem; color:#94a3b8; margin-bottom:1rem; display:block;"></i>
                    <h3 style="color:#0f172a; margin-bottom:0.5rem;">No products match these filters</h3>
                    <p style="color:#64748b; margin-bottom:1.25rem;">Try broadening your price range or rating filter to see more items.</p>
                    <button type="button" class="mk-btn-primary" onclick="resetShopFilters()" style="padding:10px 22px; font-size:0.9rem;">
                        <i class="fa-solid fa-rotate-left"></i> Reset Filters
                    </button>
                </div>`;
            if (paginationContainer) paginationContainer.style.display = 'none';
            if (pageNumbers) pageNumbers.textContent = '0 / 0';
            return;
        }

        productsToShow.forEach(product => {
            const productElement = document.createElement('div');
            productElement.className = 'product';
            productElement.onclick = () => window.location.href = `product.html?id=${product._id}`;
            productElement.innerHTML = createProductCardInnerHtml(product);
            productGrid.appendChild(productElement);
        });

        // Update pagination
        updatePaginationUI();

        attachAddToCartListeners();
    }

    function updatePaginationUI() {
        if (!paginationContainer) return;

        const totalPages = Math.ceil(filteredProducts.length / productsPerPage);
        paginationContainer.innerHTML = '';

        if (totalPages <= 1) {
            paginationContainer.style.display = 'none';
            return;
        }

        paginationContainer.style.display = 'flex';

        // Prev Button
        const prevBtn = document.createElement('button');
        prevBtn.className = `page-btn ${currentPage === 1 ? 'disabled' : ''}`;
        prevBtn.innerHTML = '<i class="fa fa-chevron-left"></i>';
        prevBtn.onclick = () => {
            if (currentPage > 1) {
                currentPage--;
                displayProducts();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        };
        paginationContainer.appendChild(prevBtn);

        // Page Numbers
        for (let i = 1; i <= totalPages; i++) {
            const pageBtn = document.createElement('button');
            pageBtn.className = `page-btn ${i === currentPage ? 'active' : ''}`;
            pageBtn.textContent = i;
            pageBtn.onclick = () => {
                currentPage = i;
                displayProducts();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            };
            paginationContainer.appendChild(pageBtn);
        }

        // Next Button
        const nextBtn = document.createElement('button');
        nextBtn.className = `page-btn ${currentPage === totalPages ? 'disabled' : ''}`;
        nextBtn.innerHTML = '<i class="fa fa-chevron-right"></i>';
        nextBtn.onclick = () => {
            if (currentPage < totalPages) {
                currentPage++;
                displayProducts();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        };
        paginationContainer.appendChild(nextBtn);
    }


    // Helper to generate full card HTML string (for slider)
    function createProductCardHtml(product) {
        return `
            <div class="product" onclick="window.location.href = 'product.html?id=${product._id}'">
                ${createProductCardInnerHtml(product)}
            </div>
        `;
    }

    // Helper for inner content (reused)
    function createProductCardInnerHtml(product) {
        // Image & Badges
        const origImg = product.image || 'assets/placeholder.png';
        const imageSrc = window.mkOptimizeImg ? window.mkOptimizeImg(origImg) : origImg;
        const rating = Number(product.rating || 4.5);
        const itemId = product._id || product.id;

        let badgeHtml = '';
        if (product.price > 50 && product.price < 100) badgeHtml = '<span class="badge sale">Sale</span>';
        else if (rating >= 4.8) badgeHtml = '<span class="badge new">Top Rated</span>';

        return `
            <div class="product-image-wrapper">
                ${badgeHtml}
                <img src="${imageSrc}" alt="${product.name}" loading="lazy" decoding="async" onerror="if(window.mkHandleImgError){mkHandleImgError(this,'${origImg}')}else{this.src='assets/placeholder.png'}">
                <div class="product-actions">
                        <button class="action-btn" onclick="event.stopPropagation(); window.location.href='product.html?id=${itemId}'" title="View Details">
                        <i class="fa-regular fa-eye"></i>
                        </button>
                </div>
            </div>
            <div class="product-info">
                <div class="product-category">${product.category || 'General'}</div>
                <h3 class="product-title">${product.name}</h3>
                <div class="rating-stars">
                    ${generateStars(rating)} <span class="rating-text">(${rating.toFixed(1)})</span>
                </div>
                <div class="price-row">
                    <div class="product-price">$${product.price ? Number(product.price).toFixed(2) : '0.00'}</div>
                    <button class="add-btn add-to-cart-btn" data-product-id="${itemId}" onclick="event.stopPropagation()">
                            Add
                    </button>
                </div>
            </div>
        `;
    }

    function attachAddToCartListeners() {
        document.querySelectorAll('.add-to-cart-btn').forEach(button => {
            button.addEventListener('click', function () {
                const productId = this.getAttribute('data-product-id');
                const product = products.find(p => (p._id || p.id) === productId);
                if (product) {
                    addToCart(product, this);
                }
            });
        });
    }

    // Add to cart functionality (Strictly authenticated; guests prompted to login)
    function addToCart(product, btn) {
        if (window.UserCart) {
            const added = window.UserCart.addItem(product, 1);
            if (!added) return; // Auth modal opened
        } else {
            alert("Please log in to add items to cart.");
            window.location.href = "login.html";
            return;
        }

        if (btn) {
            const originalText = btn.innerHTML;
            btn.innerHTML = "<i class=\"fa fa-check\"></i> Added";
            btn.style.background = "#16a34a";
            btn.style.borderColor = "#16a34a";
            setTimeout(() => {
                btn.innerHTML = originalText;
                btn.style.background = "";
                btn.style.borderColor = "";
            }, 1200);
        }
    }

    // Update cart count
    function updateCartCount() {
        if (window.updateCartCount) {
            window.updateCartCount();
            return;
        }
        const cartCount = document.querySelector('.cart-count');
        if (cartCount) {
            const cart = JSON.parse(localStorage.getItem('cart')) || [];
            const totalItems = cart.reduce((total, item) => total + item.quantity, 0);
            cartCount.textContent = totalItems > 0 ? totalItems : '';
            cartCount.style.display = totalItems > 0 ? 'inline-flex' : 'none';
        }
    }

    // Show notification
    function showNotification(messageHtml) {
        const existing = document.querySelector('.notification');
        if (existing) existing.remove();

        const notification = document.createElement('div');
        notification.className = 'notification';
        notification.innerHTML = messageHtml;
        document.body.appendChild(notification);

        // Inline styles for reliability
        Object.assign(notification.style, {
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            background: '#1e293b',
            color: 'white',
            padding: '12px 20px',
            borderRadius: '12px',
            zIndex: '9999',
            boxShadow: '0 10px 25px rgba(0,0,0,0.25)',
            fontSize: '0.95rem',
            opacity: '0',
            transform: 'translateY(20px)',
            transition: 'all 0.3s ease',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
        });

        // Trigger animation
        requestAnimationFrame(() => {
            notification.style.opacity = '1';
            notification.style.transform = 'translateY(0)';
        });

        setTimeout(() => {
            notification.style.opacity = '0';
            notification.style.transform = 'translateY(20px)';
            setTimeout(() => {
                if (notification.parentNode) notification.parentNode.removeChild(notification);
            }, 300);
        }, 3500);
    }

    // Initialize the shop when the DOM is loaded
    initShop();
});
