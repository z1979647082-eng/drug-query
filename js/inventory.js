(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory;
  else root.buildInventoryRecords = factory;
})(typeof self !== "undefined" ? self : this, function (items, catalog, engine) {
  "use strict";

  const byCas = new Map();
  const byName = new Map();
  const normalize = value => engine.normalizeName(value.normalize("NFKC"));

  for (const record of catalog) {
    const cas = engine.casDigits(record.cas);
    if (cas) byCas.set(cas, record);
    for (const name of [record.standardName, ...record.aliases, record.englishName].filter(Boolean)) {
      const key = normalize(name);
      if (!byName.has(key)) byName.set(key, new Set());
      byName.get(key).add(record);
    }
  }

  return items.map((item, index) => {
    const candidates = byName.get(normalize(item.name));
    const casMatch = item.cas && !item.casNeedsReview && byCas.get(engine.casDigits(item.cas));
    const nameMatch = !item.cas && candidates?.size === 1 && [...candidates][0];
    const conflictingName = casMatch && candidates && !candidates.has(casMatch);
    const match = conflictingName ? null : casMatch || nameMatch;
    const sheetAbbreviation = item.name.match(/[（(]([A-Z][A-Z0-9-]{1,12})[）)]$/)?.[1];
    const reasons = [
      item.casNeedsReview && "清单中的CAS号格式或校验位需核对",
      conflictingName && "清单名称与CAS号指向不同的名录记录",
      !match && "现有法规名录未能确认对应条目，请结合SDS核对",
      match?.reviewReason
    ].filter(Boolean);

    return {
      ...match,
      id: `inventory-${index + 1}`,
      standardName: item.name,
      englishName: match?.englishName || "",
      aliases: [...new Set([sheetAbbreviation, match?.standardName, ...(match?.aliases || [])]
        .filter(name => name && normalize(name) !== normalize(item.name)))],
      cas: item.cas,
      primaryCategory: match?.primaryCategory || (item.sheetTypes.length === 1 &&
        item.sheetTypes[0] === "普通化学品" ? "普通药品（清单标注）" : "法规分类待核对"),
      categoryTags: match?.categoryTags || [],
      sheetTypes: item.sheetTypes,
      actualStorage: item.locations.join("、"),
      needsManualReview: Boolean(reasons.length),
      reviewReason: reasons.join("；")
    };
  });
});
