import { PrismaClient } from "@prisma/client";

/**
 * Creates a dedicated Prisma client for testing.
 * Uses the same database but provides isolation utilities.
 */
export function createTestPrismaClient(): PrismaClient {
  return new PrismaClient({
    log: [], // Suppress logs during tests
  });
}

/**
 * Helper class to track and clean up only test-created records.
 * This avoids deleting production/development data.
 */
export class TestDataTracker {
  private createdCodes: Set<string> = new Set();

  constructor(private prisma: PrismaClient) {}

  /**
   * Registers a short code as created by tests.
   * Call this after creating a URL in tests.
   */
  track(code: string): void {
    this.createdCodes.add(code);
  }

  /**
   * Registers multiple short codes as created by tests.
   */
  trackMany(codes: string[]): void {
    codes.forEach((code) => this.createdCodes.add(code));
  }

  /**
   * Gets all tracked codes (useful for debugging).
   */
  getTrackedCodes(): string[] {
    return Array.from(this.createdCodes);
  }

  /**
   * Cleans up only the test-created records.
   * Deletes in correct order to respect foreign key constraints.
   */
  async cleanup(): Promise<void> {
    if (this.createdCodes.size === 0) return;

    const codes = Array.from(this.createdCodes);

    // Delete clicks first (child), then urls (parent)
    await this.prisma.shortUrlClick.deleteMany({
      where: {
        shortUrl: {
          code: { in: codes },
        },
      },
    });

    await this.prisma.shortUrl.deleteMany({
      where: {
        code: { in: codes },
      },
    });

    // Clear the tracked codes
    this.createdCodes.clear();
  }

  /**
   * Resets the tracker without deleting data.
   */
  reset(): void {
    this.createdCodes.clear();
  }
}

/**
 * Disconnects the Prisma client.
 */
export async function disconnectPrisma(prisma: PrismaClient): Promise<void> {
  await prisma.$disconnect();
}
