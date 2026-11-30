-- CreateTable
CREATE TABLE "trips" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "photosPerDay" INTEGER,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" DATETIME,
    "photobookUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "trip_days" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tripId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    CONSTRAINT "trip_days_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "trip_day_captions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dayId" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedBy" TEXT,
    CONSTRAINT "trip_day_captions_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "trip_days" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "trip_day_captions_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "families" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_images" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "original" TEXT NOT NULL,
    "originalExtension" TEXT NOT NULL,
    "full" TEXT,
    "i2048" TEXT,
    "i1024" TEXT,
    "i768" TEXT,
    "i512" TEXT NOT NULL,
    "i256" BLOB NOT NULL,
    "i128" BLOB NOT NULL,
    "hash" TEXT NOT NULL,
    "tripDayId" TEXT,
    "pendingForId" INTEGER,
    "caption" TEXT,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "make" TEXT,
    "model" TEXT,
    "lens" TEXT,
    "exif" JSONB,
    "cropX" REAL,
    "cropY" REAL,
    "cropWidth" REAL,
    "cropHeight" REAL,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dateWarningDismissed" BOOLEAN NOT NULL DEFAULT false,
    "date" INTEGER NOT NULL,
    "latitude" REAL,
    "longitude" REAL,
    "altitude" REAL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "isHDR" BOOLEAN NOT NULL,
    "aspectRatio" DECIMAL NOT NULL,
    "hex" TEXT NOT NULL,
    "hexa" TEXT NOT NULL,
    "rgb" TEXT NOT NULL,
    "rgba" TEXT NOT NULL,
    "isLight" BOOLEAN NOT NULL,
    "isDark" BOOLEAN NOT NULL,
    "userId" TEXT NOT NULL,
    "monthId" TEXT,
    CONSTRAINT "images_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "images_monthId_fkey" FOREIGN KEY ("monthId") REFERENCES "month" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "images_tripDayId_fkey" FOREIGN KEY ("tripDayId") REFERENCES "trip_days" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "images_pendingForId_fkey" FOREIGN KEY ("pendingForId") REFERENCES "year" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_images" ("altitude", "aspectRatio", "caption", "cropHeight", "cropWidth", "cropX", "cropY", "date", "dateWarningDismissed", "exif", "full", "hash", "height", "hex", "hexa", "i1024", "i128", "i2048", "i256", "i512", "i768", "id", "isDark", "isHDR", "isLight", "latitude", "lens", "longitude", "make", "model", "monthId", "original", "originalExtension", "pendingForId", "rgb", "rgba", "sort", "updatedAt", "userId", "width") SELECT "altitude", "aspectRatio", "caption", "cropHeight", "cropWidth", "cropX", "cropY", "date", "dateWarningDismissed", "exif", "full", "hash", "height", "hex", "hexa", "i1024", "i128", "i2048", "i256", "i512", "i768", "id", "isDark", "isHDR", "isLight", "latitude", "lens", "longitude", "make", "model", "monthId", "original", "originalExtension", "pendingForId", "rgb", "rgba", "sort", "updatedAt", "userId", "width" FROM "images";
DROP TABLE "images";
ALTER TABLE "new_images" RENAME TO "images";
CREATE INDEX "images_monthId_sort_idx" ON "images"("monthId", "sort");
CREATE INDEX "images_pendingForId_idx" ON "images"("pendingForId");
CREATE INDEX "images_tripDayId_sort_idx" ON "images"("tripDayId", "sort");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "trip_days_tripId_date_key" ON "trip_days"("tripId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "trip_day_captions_dayId_familyId_key" ON "trip_day_captions"("dayId", "familyId");

