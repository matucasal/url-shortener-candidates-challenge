import { describe, it, expect } from "vitest";
import { generateShortCode, isValidShortCode } from "./generateShortCode";

const VALID_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const CODE_LENGTH = 6;

describe("generateShortCode", () => {
  describe("format generation", () => {
    it("should generate a code with exactly 6 characters", () => {
      const code = generateShortCode();
      expect(code).toHaveLength(CODE_LENGTH);
    });

    it("should only contain valid alphanumeric characters", () => {
      const code = generateShortCode();
      for (const char of code) {
        expect(VALID_CHARS).toContain(char);
      }
    });

    it("should generate unique codes on multiple calls", () => {
      const codes = new Set<string>();
      // Generate 100 codes and verify most are unique
      // (statistically, collisions are extremely rare with 62^6 possibilities)
      for (let i = 0; i < 100; i++) {
        codes.add(generateShortCode());
      }
      // With 62^6 possibilities, 100 codes should all be unique
      expect(codes.size).toBe(100);
    });

    it("should generate codes with varied characters", () => {
      // Generate multiple codes and collect all characters
      const allChars = new Set<string>();
      for (let i = 0; i < 50; i++) {
        const code = generateShortCode();
        for (const char of code) {
          allChars.add(char);
        }
      }
      // With 50 codes * 6 chars = 300 random chars,
      // we should see a good variety (at least 20 different chars)
      expect(allChars.size).toBeGreaterThan(20);
    });
  });
});

describe("isValidShortCode", () => {
  describe("valid codes", () => {
    it("should return true for a valid 6-character alphanumeric code", () => {
      expect(isValidShortCode("abc123")).toBe(true);
      expect(isValidShortCode("ABCDEF")).toBe(true);
      expect(isValidShortCode("123456")).toBe(true);
      expect(isValidShortCode("aB3cD4")).toBe(true);
    });

    it("should return true for generated codes", () => {
      for (let i = 0; i < 10; i++) {
        const code = generateShortCode();
        expect(isValidShortCode(code)).toBe(true);
      }
    });
  });

  describe("invalid length", () => {
    it("should return false for empty string", () => {
      expect(isValidShortCode("")).toBe(false);
    });

    it("should return false for codes shorter than 6 characters", () => {
      expect(isValidShortCode("abc12")).toBe(false);
      expect(isValidShortCode("a")).toBe(false);
      expect(isValidShortCode("abcde")).toBe(false);
    });

    it("should return false for codes longer than 6 characters", () => {
      expect(isValidShortCode("abc1234")).toBe(false);
      expect(isValidShortCode("abcdefghij")).toBe(false);
    });
  });

  describe("invalid characters", () => {
    it("should return false for codes with special characters", () => {
      expect(isValidShortCode("abc12!")).toBe(false);
      expect(isValidShortCode("abc-12")).toBe(false);
      expect(isValidShortCode("abc_12")).toBe(false);
      expect(isValidShortCode("abc.12")).toBe(false);
    });

    it("should return false for codes with spaces", () => {
      expect(isValidShortCode("abc 12")).toBe(false);
      expect(isValidShortCode(" abc12")).toBe(false);
      expect(isValidShortCode("abc12 ")).toBe(false);
    });

    it("should return false for codes with unicode characters", () => {
      expect(isValidShortCode("abc12ñ")).toBe(false);
      expect(isValidShortCode("ábc123")).toBe(false);
      expect(isValidShortCode("abc12日")).toBe(false);
    });
  });
});
