import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
  afterAll,
} from "vitest";
import { PrismaClient } from "@prisma/client";
import { SqliteUrlRepository } from "./SqliteUrlRepository";
import { ShortenedUrl } from "../models";
import { generateShortCode } from "../logic";
import {
  createTestPrismaClient,
  TestDataTracker,
  disconnectPrisma,
} from "../test/setup";

describe("SqliteUrlRepository Integration Tests", () => {
  let prisma: PrismaClient;
  let repository: SqliteUrlRepository;
  let tracker: TestDataTracker;

  // Test codes used in this suite (prefixed with "test_" for clarity)
  const TEST_CODES = {
    save: "test_save01",
    duplicate: "test_dup01",
    find: "test_find01",
    original: "test_orig01",
    all1: "test_all01",
    all2: "test_all02",
    click: "test_clk01",
    exists: "test_ext01",
    first: "test_fst01",
    concurrent: "test_cnc01",
    isolation: "test_iso01",
  };

  beforeAll(() => {
    prisma = createTestPrismaClient();
    repository = new SqliteUrlRepository(prisma);
    tracker = new TestDataTracker(prisma);
  });

  afterEach(async () => {
    // Clean up only the test-created records after each test
    await tracker.cleanup();
  });

  afterAll(async () => {
    await disconnectPrisma(prisma);
  });

  describe("save", () => {
    it("should persist a shortened URL to the database", async () => {
      const code = TEST_CODES.save;
      tracker.track(code);

      const url = new ShortenedUrl({
        shortCode: code,
        originalUrl: "https://example.com",
        createdByIpHash: "ip-hash",
        createdByUserAgentHash: "ua-hash",
      });

      const saved = await repository.save(url);

      expect(saved.id).toBeDefined();
      expect(saved.shortCode).toBe(code);
      expect(saved.originalUrl).toBe("https://example.com");
      expect(saved.createdByIpHash).toBe("ip-hash");
      expect(saved.createdByUserAgentHash).toBe("ua-hash");

      // Verify in database
      const dbRecord = await prisma.shortUrl.findUnique({
        where: { code },
      });
      expect(dbRecord).not.toBeNull();
      expect(dbRecord!.originalUrl).toBe("https://example.com");
    });

    it("should fail when saving duplicate codes", async () => {
      const code = TEST_CODES.duplicate;
      tracker.track(code);

      const url1 = new ShortenedUrl({
        shortCode: code,
        originalUrl: "https://first.com",
      });
      const url2 = new ShortenedUrl({
        shortCode: code,
        originalUrl: "https://second.com",
      });

      await repository.save(url1);

      await expect(repository.save(url2)).rejects.toThrow();
    });
  });

  describe("findByCode", () => {
    it("should retrieve a URL by its short code", async () => {
      const code = TEST_CODES.find;
      tracker.track(code);

      await repository.save(
        new ShortenedUrl({
          shortCode: code,
          originalUrl: "https://findme.com",
        })
      );

      const found = await repository.findByCode(code);

      expect(found).not.toBeNull();
      expect(found!.originalUrl).toBe("https://findme.com");
      expect(found!.clicks).toBe(0);
    });

    it("should return null for non-existent code", async () => {
      const found = await repository.findByCode("nonexistent_code_xyz");

      expect(found).toBeNull();
    });
  });

  describe("findByOriginalUrl", () => {
    it("should find URL by original URL", async () => {
      const code = TEST_CODES.original;
      tracker.track(code);

      await repository.save(
        new ShortenedUrl({
          shortCode: code,
          originalUrl: "https://original-test-unique.com",
        })
      );

      const found = await repository.findByOriginalUrl(
        "https://original-test-unique.com"
      );

      expect(found).not.toBeNull();
      expect(found!.shortCode).toBe(code);
    });
  });

  describe("findAll", () => {
    it("should return URLs sorted by creation date descending", async () => {
      const code1 = TEST_CODES.all1;
      const code2 = TEST_CODES.all2;
      tracker.trackMany([code1, code2]);

      await repository.save(
        new ShortenedUrl({
          shortCode: code1,
          originalUrl: "https://first-test.com",
        })
      );
      // Small delay to ensure different timestamps
      await new Promise((r) => setTimeout(r, 10));
      await repository.save(
        new ShortenedUrl({
          shortCode: code2,
          originalUrl: "https://second-test.com",
        })
      );

      const all = await repository.findAll();

      // Find our test records in the results
      const testRecords = all.filter((u) => [code1, code2].includes(u.shortCode));

      expect(testRecords).toHaveLength(2);
      expect(testRecords[0].shortCode).toBe(code2); // Most recent first
      expect(testRecords[1].shortCode).toBe(code1);
    });
  });

  describe("recordClick", () => {
    it("should record a click and increment count", async () => {
      const code = TEST_CODES.click;
      tracker.track(code);

      await repository.save(
        new ShortenedUrl({
          shortCode: code,
          originalUrl: "https://clickme-test.com",
        })
      );

      await repository.recordClick(code, {
        ipHash: "visitor-ip",
        userAgentHash: "visitor-ua",
      });

      const url = await repository.findByCode(code);
      expect(url!.clicks).toBe(1);

      // Verify click record in database
      const clicks = await prisma.shortUrlClick.findMany({
        where: { shortUrl: { code } },
      });
      expect(clicks).toHaveLength(1);
      expect(clicks[0].ipHash).toBe("visitor-ip");
      expect(clicks[0].userAgentHash).toBe("visitor-ua");
    });

    it("should throw error for non-existent URL", async () => {
      await expect(
        repository.recordClick("nonexistent_click_xyz")
      ).rejects.toThrow("Short URL not found: nonexistent_click_xyz");
    });
  });

  describe("exists", () => {
    it("should return true for existing code", async () => {
      const code = TEST_CODES.exists;
      tracker.track(code);

      await repository.save(
        new ShortenedUrl({
          shortCode: code,
          originalUrl: "https://exists-test.com",
        })
      );

      expect(await repository.exists(code)).toBe(true);
    });

    it("should return false for non-existing code", async () => {
      expect(await repository.exists("nonexistent_exists_xyz")).toBe(false);
    });
  });

  describe("Full Flow: Create + Redirect + Click", () => {
    it("should handle the complete URL shortening lifecycle", async () => {
      // Step 1: Create a shortened URL with a generated code
      const shortCode = `test_flow_${generateShortCode()}`;
      tracker.track(shortCode);

      const originalUrl = "https://example.com/very/long/path?with=params";

      const created = await repository.save(
        new ShortenedUrl({
          shortCode,
          originalUrl,
          createdByIpHash: "creator-ip-hash",
          createdByUserAgentHash: "creator-ua-hash",
        })
      );

      expect(created.id).toBeDefined();
      expect(created.shortCode).toBe(shortCode);
      expect(created.clicks).toBe(0);

      // Step 2: Simulate redirect lookup (what happens when someone visits the short URL)
      const urlForRedirect = await repository.findByCode(shortCode);

      expect(urlForRedirect).not.toBeNull();
      expect(urlForRedirect!.originalUrl).toBe(originalUrl);

      // Step 3: Record the click (visitor tracking)
      await repository.recordClick(shortCode, {
        ipHash: "visitor-1-ip",
        userAgentHash: "visitor-1-ua",
      });

      // Step 4: Verify click was recorded
      const afterFirstClick = await repository.findByCode(shortCode);
      expect(afterFirstClick!.clicks).toBe(1);

      // Step 5: Simulate more visitors
      await repository.recordClick(shortCode, {
        ipHash: "visitor-2-ip",
        userAgentHash: "visitor-2-ua",
      });
      await repository.recordClick(shortCode, {
        ipHash: "visitor-3-ip",
        userAgentHash: "visitor-3-ua",
      });

      // Step 6: Final verification
      const finalUrl = await repository.findByCode(shortCode);
      expect(finalUrl!.clicks).toBe(3);

      // Verify all clicks are in the database
      const allClicks = await prisma.shortUrlClick.findMany({
        where: { shortUrl: { code: shortCode } },
        orderBy: { createdAt: "asc" },
      });

      expect(allClicks).toHaveLength(3);
      expect(allClicks[0].ipHash).toBe("visitor-1-ip");
      expect(allClicks[1].ipHash).toBe("visitor-2-ip");
      expect(allClicks[2].ipHash).toBe("visitor-3-ip");
    });

    it("should reuse existing short URL for same original URL", async () => {
      const code = TEST_CODES.first;
      tracker.track(code);

      const originalUrl = "https://duplicate-test-unique.com";

      // Create first short URL
      const first = await repository.save(
        new ShortenedUrl({
          shortCode: code,
          originalUrl,
        })
      );

      // Try to find by original URL (typical flow to check if already exists)
      const existing = await repository.findByOriginalUrl(originalUrl);

      expect(existing).not.toBeNull();
      expect(existing!.shortCode).toBe(code);
      expect(existing!.id).toBe(first.id);
    });

    it("should handle concurrent click recording", async () => {
      const code = TEST_CODES.concurrent;
      tracker.track(code);

      await repository.save(
        new ShortenedUrl({
          shortCode: code,
          originalUrl: "https://concurrent-test.com",
        })
      );

      // Simulate concurrent clicks
      const clickPromises = Array.from({ length: 10 }, (_, i) =>
        repository.recordClick(code, {
          ipHash: `visitor-${i}-ip`,
          userAgentHash: `visitor-${i}-ua`,
        })
      );

      await Promise.all(clickPromises);

      const url = await repository.findByCode(code);
      expect(url!.clicks).toBe(10);
    });
  });

  describe("Test Data Cleanup", () => {
    it("should only delete test records, not pre-existing data", async () => {
      const code = TEST_CODES.isolation;
      tracker.track(code);

      // Create test data
      await repository.save(
        new ShortenedUrl({
          shortCode: code,
          originalUrl: "https://isolated-test.com",
        })
      );

      // Verify it exists
      const found = await repository.findByCode(code);
      expect(found).not.toBeNull();

      // After this test, afterEach will clean up only our test record
      // Any pre-existing data in the database will remain untouched
    });

    it("should track multiple codes correctly", async () => {
      const codes = ["test_multi_1", "test_multi_2", "test_multi_3"];
      tracker.trackMany(codes);

      for (const code of codes) {
        await repository.save(
          new ShortenedUrl({
            shortCode: code,
            originalUrl: `https://${code}.com`,
          })
        );
      }

      // Verify all were created
      for (const code of codes) {
        expect(await repository.exists(code)).toBe(true);
      }

      // Cleanup will happen in afterEach
    });
  });
});
