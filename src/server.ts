import express, { Request, Response } from 'express';
import path from 'path';
import Parser from 'rss-parser';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, '../public')));

type Article = {
    title: string;
    description: string;
    image: string;
    url: string;
    source: string;
    publishedAt: string;
};

// Custom types for RSS parser to extract images if available in specific tags
type CustomFeed = {};
type CustomItem = {
    'media:content': any;
    'media:thumbnail': any;
    'media:group': any;
    enclosure: any;
    image: any;
};

const parser = new Parser<CustomFeed, CustomItem>({
    customFields: {
        item: [
            ['media:content', 'mediaContent'],
            ['media:thumbnail', 'mediaThumbnail'],
            ['media:group', 'mediaGroup'],
            ['enclosure', 'enclosure'],
            ['image', 'image']
        ]
    }
});

// Using broadly available public RSS feeds for geopolitics and finance
const feeds = [
    { url: 'https://finance.yahoo.com/news/rssindex', source: 'Yahoo Finance' },
    { url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362', source: 'CNBC World' },
    { url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664', source: 'CNBC Finance' },
    { url: 'http://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC World' },
    { url: 'http://feeds.bbci.co.uk/news/business/rss.xml', source: 'BBC Business' }
];

const keywords = [
    'economy', 'inflation', 'interest rates', 'war', 'oil', 'central bank',
    'sanctions', 'stocks', 'recession', 'gdp', 'markets', 'geopolitics'
];

let cachedNews: Article[] = [];
let cacheTimestamp: number = 0;
const CACHE_DURATION = 10 * 60 * 1000; // 10 minutes

function extractImage(item: any): string {
    if (item.enclosure && item.enclosure.url) {
        return item.enclosure.url;
    }
    if (item.mediaContent && item.mediaContent['$'] && item.mediaContent['$'].url) {
        return item.mediaContent['$'].url;
    }
    if (Array.isArray(item.mediaContent) && item.mediaContent[0] && item.mediaContent[0]['$'] && item.mediaContent[0]['$'].url) {
        return item.mediaContent[0]['$'].url;
    }
    if (item.mediaThumbnail && item.mediaThumbnail['$'] && item.mediaThumbnail['$'].url) {
        return item.mediaThumbnail['$'].url;
    }
    if (item.mediaGroup && item.mediaGroup['media:content'] && item.mediaGroup['media:content'][0] && item.mediaGroup['media:content'][0]['$'] && item.mediaGroup['media:content'][0]['$'].url) {
        return item.mediaGroup['media:content'][0]['$'].url;
    }
    if (item.image && typeof item.image === 'string') {
        return item.image;
    }
    if (item.image && item.image.url) {
        return item.image.url;
    }
    // Try to find an img tag in the content
    const content = item.content || item.contentSnippet || '';
    const imgMatch = content.match(/<img[^>]+src="([^">]+)"/i);
    if (imgMatch) {
        return imgMatch[1];
    }
    return '';
}

function truncate(str: string, maxLen: number): string {
    if (!str) return '';
    // Strip HTML tags for clean description
    const cleanStr = str.replace(/<[^>]*>?/gm, '');
    if (cleanStr.length <= maxLen) return cleanStr;
    return cleanStr.substring(0, maxLen - 3).trim() + '...';
}

async function fetchAllNews(): Promise<Article[]> {
    const articles: Article[] = [];

    const fetchPromises = feeds.map(async (feed) => {
        try {
            const feedResult = await parser.parseURL(feed.url);

            feedResult.items.forEach(item => {
                const titleMatch = item.title?.toLowerCase() || '';
                const descMatch = item.contentSnippet?.toLowerCase() || item.content?.toLowerCase() || '';

                // Filter by keywords
                const hasKeyword = keywords.some(kw => titleMatch.includes(kw) || descMatch.includes(kw));

                if (hasKeyword) {
                    articles.push({
                        title: item.title || 'No title',
                        description: truncate(item.contentSnippet || item.content || '', 150),
                        image: extractImage(item),
                        url: item.link || '',
                        source: feed.source,
                        publishedAt: item.isoDate || item.pubDate || new Date().toISOString()
                    });
                }
            });
        } catch (err) {
            console.error(`Error fetching feed from ${feed.source}:`, err);
        }
    });

    await Promise.allSettled(fetchPromises);

    // Deduplicate by URL
    const uniqueUrls = new Set<string>();
    const filteredArticles = articles.filter(a => {
        if (uniqueUrls.has(a.url)) return false;
        uniqueUrls.add(a.url);
        return true;
    });

    // Sort by date, newest first
    filteredArticles.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    // Limit to 75 max (5 pages * 15 articles)
    return filteredArticles.slice(0, 75);
}

app.get('/api/news', async (req: Request, res: Response) => {
    try {
        const page = parseInt(req.query.page as string) || 1;
        const limit = 15;

        // Check if cache expired or empty
        const now = Date.now();
        if (now - cacheTimestamp > CACHE_DURATION || cachedNews.length === 0) {
            console.log('Fetching fresh news data...');
            cachedNews = await fetchAllNews();
            cacheTimestamp = now;
        }

        // Ensure we only ever have up to 75 items and 5 pages
        const maxItems = Math.min(cachedNews.length, 75);
        const safePage = Math.max(1, Math.min(page, 5));

        const startIndex = (safePage - 1) * limit;
        const endIndex = Math.min(startIndex + limit, maxItems);

        const paginated = cachedNews.slice(startIndex, endIndex);

        res.json(paginated);
    } catch (err) {
        console.error('Error serving news API:', err);
        res.status(500).json({ error: 'Failed to fetch news' });
    }
});

app.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
});
