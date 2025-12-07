import express from "express";
import cors from "cors";
import Parser from "rss-parser";
import fetch from "node-fetch";

const app = express();
app.use(cors());
app.use(express.json());
const parser = new Parser();


async function fetchRss(url, sourceName) {
  try {
    
    const resp = await fetch(url, { headers: { "User-Agent": "NewsHub/1.0 (+https://example.com)" }});
    const text = await resp.text();
    const feed = await parser.parseString(text);
    const articles = (feed.items || []).map(item => ({
      source: sourceName,
      title: item.title || "",
      description: item.contentSnippet || item.content || item.description || "",
      url: item.link || item.guid || "",
      urlToImage: item.enclosure ? item.enclosure.url : (item["media:content"] && item["media:content"].$ && item["media:content"].$.url) || "",
      publishedAt: item.isoDate || item.pubDate || "",
      raw: item
    }));
    return articles;
  } catch (e) {
    console.error("RSS fetch error for", url, e.message);
    return [];
  }
}


function googleNewsUrlForCategory(category) {
  
  if (!category || category === "general") return "https://news.google.com/rss";
  
  return `https://news.google.com/rss/search?q=${encodeURIComponent(category)}&hl=en-IN&gl=IN&ceid=IN:en`;
}


app.get("/api/news", async (req, res) => {
  const source = (req.query.source || "google").toLowerCase(); 
  const category = (req.query.category || "general").toLowerCase();

  try {
    let articles = [];

    if (source === "bbc") {
      
      const url = "http://feeds.bbci.co.uk/news/rss.xml";
      articles = await fetchRss(url, "BBC");
    } else if (source === "google") {
      const url = googleNewsUrlForCategory(category);
      articles = await fetchRss(url, "GoogleNews");
    } else if (source === "reddit") {
      
      const subreddit = category === "general" ? "worldnews" : category;
      const url = `https://www.reddit.com/r/${subreddit}/.rss`;
      articles = await fetchRss(url, "Reddit");
    } else {
      return res.status(400).json({ error: "Source is not working currently. Use other source bbc|google|reddit" });
    }

    
    const seen = new Set();
    const dedup = [];
    for (const a of articles) {
      if (!a.url) continue;
      if (seen.has(a.url)) continue;
      seen.add(a.url);
      dedup.push(a);
    }

    
    dedup.sort((x,y) => {
      const dx = x.publishedAt ? new Date(x.publishedAt).getTime() : 0;
      const dy = y.publishedAt ? new Date(y.publishedAt).getTime() : 0;
      return dy - dx;
    });

    
    res.json({ source, category, count: dedup.length, articles: dedup.slice(0,40) });
  } catch (err) {
    console.error("Error /api/news", err.message || err);
    res.status(500).json({ error: "Sorry! Failed to fetch news" });
  }
});


import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("*", (req,res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`NewsHub backend running on the port ${PORT}`));
