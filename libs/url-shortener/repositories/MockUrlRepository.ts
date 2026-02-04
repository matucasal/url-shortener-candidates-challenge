import { ShortenedUrl } from "../models";
import type { UrlRepository, RecordClickOptions } from "./UrlRepository";

interface StoredUrl {
  id: number;
  code: string;
  originalUrl: string;
  createdAt: Date;
  createdByIpHash?: string | null;
  createdByUserAgentHash?: string | null;
}

interface StoredClick {
  id: number;
  shortUrlId: number;
  createdAt: Date;
  ipHash?: string | null;
  userAgentHash?: string | null;
}

/**
 * In-memory mock implementation of UrlRepository for unit testing.
 * Stores data in memory and provides full control over behavior.
 */
export class MockUrlRepository implements UrlRepository {
  private urls: Map<string, StoredUrl> = new Map();
  private clicks: StoredClick[] = [];
  private nextUrlId = 1;
  private nextClickId = 1;

  // Counters for verifying method calls
  public saveCalled = 0;
  public findByCodeCalled = 0;
  public findByOriginalUrlCalled = 0;
  public findAllCalled = 0;
  public recordClickCalled = 0;
  public existsCalled = 0;

  /**
   * Resets the mock state (data and counters)
   */
  reset(): void {
    this.urls.clear();
    this.clicks = [];
    this.nextUrlId = 1;
    this.nextClickId = 1;
    this.resetCounters();
  }

  /**
   * Resets only the call counters
   */
  resetCounters(): void {
    this.saveCalled = 0;
    this.findByCodeCalled = 0;
    this.findByOriginalUrlCalled = 0;
    this.findAllCalled = 0;
    this.recordClickCalled = 0;
    this.existsCalled = 0;
  }

  /**
   * Gets the number of stored URLs
   */
  getUrlCount(): number {
    return this.urls.size;
  }

  /**
   * Gets the number of stored clicks
   */
  getClickCount(): number {
    return this.clicks.length;
  }

  /**
   * Gets clicks for a specific URL code
   */
  getClicksForCode(code: string): StoredClick[] {
    const url = this.urls.get(code);
    if (!url) return [];
    return this.clicks.filter((click) => click.shortUrlId === url.id);
  }

  async save(shortenedUrl: ShortenedUrl): Promise<ShortenedUrl> {
    this.saveCalled++;

    const stored: StoredUrl = {
      id: this.nextUrlId++,
      code: shortenedUrl.shortCode,
      originalUrl: shortenedUrl.originalUrl,
      createdAt: shortenedUrl.createdAt,
      createdByIpHash: shortenedUrl.createdByIpHash,
      createdByUserAgentHash: shortenedUrl.createdByUserAgentHash,
    };

    this.urls.set(stored.code, stored);

    return new ShortenedUrl({
      id: stored.id,
      shortCode: stored.code,
      originalUrl: stored.originalUrl,
      createdAt: stored.createdAt,
      createdByIpHash: stored.createdByIpHash,
      createdByUserAgentHash: stored.createdByUserAgentHash,
      clicks: 0,
    });
  }

  async findByCode(code: string): Promise<ShortenedUrl | null> {
    this.findByCodeCalled++;

    const stored = this.urls.get(code);
    if (!stored) return null;

    const clickCount = this.clicks.filter(
      (click) => click.shortUrlId === stored.id
    ).length;

    return new ShortenedUrl({
      id: stored.id,
      shortCode: stored.code,
      originalUrl: stored.originalUrl,
      createdAt: stored.createdAt,
      createdByIpHash: stored.createdByIpHash,
      createdByUserAgentHash: stored.createdByUserAgentHash,
      clicks: clickCount,
    });
  }

  async findByOriginalUrl(originalUrl: string): Promise<ShortenedUrl | null> {
    this.findByOriginalUrlCalled++;

    for (const stored of this.urls.values()) {
      if (stored.originalUrl === originalUrl) {
        const clickCount = this.clicks.filter(
          (click) => click.shortUrlId === stored.id
        ).length;

        return new ShortenedUrl({
          id: stored.id,
          shortCode: stored.code,
          originalUrl: stored.originalUrl,
          createdAt: stored.createdAt,
          createdByIpHash: stored.createdByIpHash,
          createdByUserAgentHash: stored.createdByUserAgentHash,
          clicks: clickCount,
        });
      }
    }

    return null;
  }

  async findAll(): Promise<ShortenedUrl[]> {
    this.findAllCalled++;

    return Array.from(this.urls.values())
      .map((stored) => {
        const clickCount = this.clicks.filter(
          (click) => click.shortUrlId === stored.id
        ).length;

        return new ShortenedUrl({
          id: stored.id,
          shortCode: stored.code,
          originalUrl: stored.originalUrl,
          createdAt: stored.createdAt,
          createdByIpHash: stored.createdByIpHash,
          createdByUserAgentHash: stored.createdByUserAgentHash,
          clicks: clickCount,
        });
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async recordClick(code: string, options?: RecordClickOptions): Promise<void> {
    this.recordClickCalled++;

    const stored = this.urls.get(code);
    if (!stored) {
      throw new Error(`Short URL not found: ${code}`);
    }

    this.clicks.push({
      id: this.nextClickId++,
      shortUrlId: stored.id,
      createdAt: new Date(),
      ipHash: options?.ipHash,
      userAgentHash: options?.userAgentHash,
    });
  }

  async exists(code: string): Promise<boolean> {
    this.existsCalled++;
    return this.urls.has(code);
  }
}
