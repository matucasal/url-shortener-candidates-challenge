import { describe, it, expect, beforeEach } from "vitest";
import { MockUrlRepository } from "./MockUrlRepository";
import { ShortenedUrl } from "../models";
import { generateShortCode } from "../logic";

describe("UrlRepository (with MockUrlRepository)", () => {
  let repository: MockUrlRepository;

  beforeEach(() => {
    repository = new MockUrlRepository();
  });

  describe("save", () => {
    it("should save a shortened URL and return it with an ID", async () => {
      const url = new ShortenedUrl({
        shortCode: "abc123",
        originalUrl: "https://example.com",
      });

      const saved = await repository.save(url);

      expect(saved.id).toBeDefined();
      expect(saved.shortCode).toBe("abc123");
      expect(saved.originalUrl).toBe("https://example.com");
      expect(saved.clicks).toBe(0);
      expect(repository.saveCalled).toBe(1);
    });

    it("should increment ID for each saved URL", async () => {
      const url1 = new ShortenedUrl({
        shortCode: "abc123",
        originalUrl: "https://example1.com",
      });
      const url2 = new ShortenedUrl({
        shortCode: "def456",
        originalUrl: "https://example2.com",
      });

      const saved1 = await repository.save(url1);
      const saved2 = await repository.save(url2);

      expect(saved2.id).toBe(saved1.id! + 1);
    });

    it("should preserve optional fields when saving", async () => {
      const url = new ShortenedUrl({
        shortCode: "abc123",
        originalUrl: "https://example.com",
        createdByIpHash: "ip-hash-123",
        createdByUserAgentHash: "ua-hash-456",
      });

      const saved = await repository.save(url);

      expect(saved.createdByIpHash).toBe("ip-hash-123");
      expect(saved.createdByUserAgentHash).toBe("ua-hash-456");
    });
  });

  describe("findByCode", () => {
    it("should find a saved URL by its code", async () => {
      const url = new ShortenedUrl({
        shortCode: "abc123",
        originalUrl: "https://example.com",
      });
      await repository.save(url);

      const found = await repository.findByCode("abc123");

      expect(found).not.toBeNull();
      expect(found!.originalUrl).toBe("https://example.com");
      expect(repository.findByCodeCalled).toBe(1);
    });

    it("should return null for non-existent code", async () => {
      const found = await repository.findByCode("nonexistent");

      expect(found).toBeNull();
    });

    it("should include click count in returned URL", async () => {
      const url = new ShortenedUrl({
        shortCode: "abc123",
        originalUrl: "https://example.com",
      });
      await repository.save(url);
      await repository.recordClick("abc123");
      await repository.recordClick("abc123");

      const found = await repository.findByCode("abc123");

      expect(found!.clicks).toBe(2);
    });
  });

  describe("findByOriginalUrl", () => {
    it("should find a saved URL by its original URL", async () => {
      const url = new ShortenedUrl({
        shortCode: "abc123",
        originalUrl: "https://example.com",
      });
      await repository.save(url);

      const found = await repository.findByOriginalUrl("https://example.com");

      expect(found).not.toBeNull();
      expect(found!.shortCode).toBe("abc123");
      expect(repository.findByOriginalUrlCalled).toBe(1);
    });

    it("should return null for non-existent original URL", async () => {
      const found = await repository.findByOriginalUrl("https://notfound.com");

      expect(found).toBeNull();
    });
  });

  describe("findAll", () => {
    it("should return all saved URLs", async () => {
      await repository.save(
        new ShortenedUrl({
          shortCode: "abc123",
          originalUrl: "https://example1.com",
        })
      );
      await repository.save(
        new ShortenedUrl({
          shortCode: "def456",
          originalUrl: "https://example2.com",
        })
      );

      const all = await repository.findAll();

      expect(all).toHaveLength(2);
      expect(repository.findAllCalled).toBe(1);
    });

    it("should return empty array when no URLs exist", async () => {
      const all = await repository.findAll();

      expect(all).toHaveLength(0);
    });

    it("should return URLs sorted by createdAt descending", async () => {
      const url1 = new ShortenedUrl({
        shortCode: "first1",
        originalUrl: "https://first.com",
        createdAt: new Date("2024-01-01"),
      });
      const url2 = new ShortenedUrl({
        shortCode: "second",
        originalUrl: "https://second.com",
        createdAt: new Date("2024-06-01"),
      });
      const url3 = new ShortenedUrl({
        shortCode: "third3",
        originalUrl: "https://third.com",
        createdAt: new Date("2024-03-01"),
      });

      await repository.save(url1);
      await repository.save(url2);
      await repository.save(url3);

      const all = await repository.findAll();

      expect(all[0].shortCode).toBe("second"); // Most recent
      expect(all[1].shortCode).toBe("third3");
      expect(all[2].shortCode).toBe("first1"); // Oldest
    });
  });

  describe("recordClick", () => {
    it("should record a click for an existing URL", async () => {
      await repository.save(
        new ShortenedUrl({
          shortCode: "abc123",
          originalUrl: "https://example.com",
        })
      );

      await repository.recordClick("abc123");

      expect(repository.recordClickCalled).toBe(1);
      expect(repository.getClickCount()).toBe(1);
    });

    it("should throw error when recording click for non-existent URL", async () => {
      await expect(repository.recordClick("nonexistent")).rejects.toThrow(
        "Short URL not found: nonexistent"
      );
    });

    it("should store click metadata (ipHash, userAgentHash)", async () => {
      await repository.save(
        new ShortenedUrl({
          shortCode: "abc123",
          originalUrl: "https://example.com",
        })
      );

      await repository.recordClick("abc123", {
        ipHash: "ip-hash-123",
        userAgentHash: "ua-hash-456",
      });

      const clicks = repository.getClicksForCode("abc123");
      expect(clicks).toHaveLength(1);
      expect(clicks[0].ipHash).toBe("ip-hash-123");
      expect(clicks[0].userAgentHash).toBe("ua-hash-456");
    });

    it("should increment click count correctly", async () => {
      await repository.save(
        new ShortenedUrl({
          shortCode: "abc123",
          originalUrl: "https://example.com",
        })
      );

      await repository.recordClick("abc123");
      await repository.recordClick("abc123");
      await repository.recordClick("abc123");

      const url = await repository.findByCode("abc123");
      expect(url!.clicks).toBe(3);
    });
  });

  describe("exists", () => {
    it("should return true for existing code", async () => {
      await repository.save(
        new ShortenedUrl({
          shortCode: "abc123",
          originalUrl: "https://example.com",
        })
      );

      const exists = await repository.exists("abc123");

      expect(exists).toBe(true);
      expect(repository.existsCalled).toBe(1);
    });

    it("should return false for non-existing code", async () => {
      const exists = await repository.exists("nonexistent");

      expect(exists).toBe(false);
    });
  });

  describe("reset functionality", () => {
    it("should clear all data on reset", async () => {
      await repository.save(
        new ShortenedUrl({
          shortCode: "abc123",
          originalUrl: "https://example.com",
        })
      );
      await repository.recordClick("abc123");

      repository.reset();

      expect(repository.getUrlCount()).toBe(0);
      expect(repository.getClickCount()).toBe(0);
      expect(await repository.findByCode("abc123")).toBeNull();
    });

    it("should reset call counters", async () => {
      await repository.save(
        new ShortenedUrl({
          shortCode: "abc123",
          originalUrl: "https://example.com",
        })
      );
      await repository.findByCode("abc123");

      repository.resetCounters();

      expect(repository.saveCalled).toBe(0);
      expect(repository.findByCodeCalled).toBe(0);
    });
  });

  describe("integration with generateShortCode", () => {
    it("should work with generated short codes", async () => {
      const code = generateShortCode();
      const url = new ShortenedUrl({
        shortCode: code,
        originalUrl: "https://example.com",
      });

      const saved = await repository.save(url);
      const found = await repository.findByCode(code);

      expect(found).not.toBeNull();
      expect(found!.shortCode).toBe(code);
    });
  });
});
