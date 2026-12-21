import { defineConfig } from "vitest/config";

// Kökteki web vitest yapılandırması yukarı doğru aranıp bulunmasın diye kendi yapılandırması.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
