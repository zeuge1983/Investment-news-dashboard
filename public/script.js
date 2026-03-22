document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('year').textContent = new Date().getFullYear();

    const elements = {
        grid: document.getElementById('news-grid'),
        loading: document.getElementById('loading'),
        error: document.getElementById('error'),
        noResults: document.getElementById('no-results'),
        statusContainer: document.getElementById('status-container'),
        pagination: document.getElementById('pagination'),
        prevBtn: document.getElementById('prev-btn'),
        nextBtn: document.getElementById('next-btn'),
        currentPageSpan: document.getElementById('current-page'),
        totalPagesSpan: document.getElementById('total-pages')
    };

    let currentPage = 1;
    let fetching = false;
    const maxPages = 5; // Hard constraint based on requirements

    // Placeholder image for articles without media
    const PLACEHOLDER_IMG = 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80';

    async function fetchNews(page) {
        if (fetching) return;
        fetching = true;

        // Setup UI for fetching state
        elements.grid.innerHTML = '';
        elements.grid.classList.add('hidden');
        elements.pagination.classList.add('hidden');
        elements.error.classList.add('hidden');
        elements.noResults.classList.add('hidden');

        elements.statusContainer.classList.remove('hidden');
        elements.loading.classList.remove('hidden');
        elements.loading.classList.add('flex');

        try {
            const response = await fetch(`/api/news?page=${page}`);
            if (!response.ok) throw new Error('Network response was not ok');

            const articles = await response.json();

            elements.loading.classList.add('hidden');
            elements.loading.classList.remove('flex');

            if (!articles || articles.length === 0) {
                if (page === 1) {
                    elements.noResults.classList.remove('hidden');
                    elements.noResults.classList.add('flex');
                } else {
                    // Hidden if end of results reached early
                    elements.statusContainer.classList.add('hidden');
                }
            } else {
                elements.statusContainer.classList.add('hidden');
                renderArticles(articles);

                // Show pagination
                elements.pagination.classList.remove('hidden');
                elements.pagination.classList.add('flex');

                updatePaginationUI(articles.length);
            }

        } catch (error) {
            console.error('Fetch error:', error);
            elements.loading.classList.add('hidden');
            elements.loading.classList.remove('flex');
            elements.error.classList.remove('hidden');
            elements.error.classList.add('flex');
        } finally {
            fetching = false;
        }
    }

    function renderArticles(articles) {
        elements.grid.innerHTML = ''; // Clear container
        elements.grid.classList.remove('hidden');

        articles.forEach(article => {
            const imgUrl = article.image || PLACEHOLDER_IMG;

            // Format nice published date
            let dateStr = 'Unknown date';
            if (article.publishedAt) {
                const dateObj = new Date(article.publishedAt);
                dateStr = dateObj.toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                });
            }

            const card = document.createElement('a');
            card.href = article.url;
            card.target = '_blank';
            card.rel = 'noopener noreferrer';
            card.className = 'card-hover bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col h-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500';

            card.innerHTML = `
                <div class="h-48 overflow-hidden bg-gray-100 flex-shrink-0 relative">
                    <img src="${imgUrl}" alt="Article image" class="w-full h-full object-cover" onerror="this.src='${PLACEHOLDER_IMG}';">
                    <div class="absolute top-3 left-3 bg-blue-900 text-white text-xs font-bold px-2 py-1 rounded shadow-sm opacity-90">
                        ${escapeHtml(article.source || 'News')}
                    </div>
                </div>
                <div class="p-5 flex flex-col flex-grow">
                    <p class="text-xs text-blue-600 mb-2 font-semibold uppercase tracking-wide">${escapeHtml(dateStr)}</p>
                    <h2 class="text-lg font-bold text-gray-900 leading-snug mb-3 line-clamp-3">${escapeHtml(article.title)}</h2>
                    <p class="text-gray-600 text-sm flex-grow line-clamp-3">${escapeHtml(article.description || '')}</p>
                </div>
            `;

            elements.grid.appendChild(card);
        });
    }

    function updatePaginationUI(itemsCount) {
        elements.currentPageSpan.textContent = currentPage;

        elements.prevBtn.disabled = (currentPage === 1);

        const isEnd = currentPage >= maxPages || itemsCount < 15;
        elements.nextBtn.disabled = isEnd;

        let actualMaxPages = maxPages;
        if (itemsCount < 15) {
            actualMaxPages = currentPage;
        }
        elements.totalPagesSpan.textContent = actualMaxPages;
    }

    elements.prevBtn.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            fetchNews(currentPage);
            window.scrollTo(0, 0);
        }
    });

    elements.nextBtn.addEventListener('click', () => {
        if (currentPage < maxPages) {
            currentPage++;
            fetchNews(currentPage);
            window.scrollTo(0, 0);
        }
    });

    function escapeHtml(unsafe) {
        if (!unsafe) return '';
        return unsafe
            .toString()
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    // Initialize application
    fetchNews(currentPage);
});
