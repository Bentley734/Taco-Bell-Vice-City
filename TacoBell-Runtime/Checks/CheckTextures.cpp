// Read-only validation. Compile with the unmodified VISE 0.9.9 texture parser,
// planner and pool reader. No game code or plugin entry point is executed.
#include "dgtex.hpp"
#include "planner.hpp"
#include "pool_io.hpp"

#include <algorithm>
#include <array>
#include <cstdint>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <map>
#include <stdexcept>
#include <string>
#include <vector>

namespace fs = std::filesystem;
using namespace vise_textures;
using Byte = std::uint8_t;
using U64 = std::uint64_t;
using Record = std::array<Byte, 16>;
using Entries = std::map<U64, const DgtexItem*>;
constexpr std::size_t expected_files = 47;
constexpr U64 budget = 1ull << 30;

static void check(bool ok, const std::string& reason) {
    if (!ok) throw std::runtime_error(reason);
}

static std::string normalized(std::string rel) {
    std::replace(rel.begin(), rel.end(), '/', '\\');
    return lower_ascii(rel);
}

static std::vector<NamedDgtex> load(const fs::path& folder) {
    std::vector<fs::path> paths;
    for (const auto& e : fs::recursive_directory_iterator(folder)) {
        if (e.is_regular_file() && lower_ascii(e.path().extension().string()) == ".dgtex") {
            paths.push_back(e.path());
        }
    }
    check(paths.size() == expected_files, "Expected 47 .dgtex files, found " + std::to_string(paths.size()));
    std::sort(paths.begin(), paths.end());
    std::vector<NamedDgtex> files;
    U64 total = 0;
    for (const auto& path : paths) {
        NamedDgtex f;
        f.file = path.lexically_relative(folder).string();
        const auto size = fs::file_size(path);
        check(size >= 512 && size <= budget - total, f.file + ": invalid size or VISE budget exceeded");
        total += size;
        std::vector<Byte> buf(static_cast<std::size_t>(size));
        std::ifstream input(path, std::ios::binary);
        check(!!input.read(reinterpret_cast<char*>(buf.data()), static_cast<std::streamsize>(size)),
              f.file + ": incomplete read");
        const auto error = parse_dgtex(buf, f.file, f.item);
        check(error.empty(), f.file + ": " + error);
        check(f.item.action == DgtexAction::Replace, f.file + ": action must be replace");
        const auto rel = normalized(f.item.pool_rel);
        check(rel.starts_with("data\\ttdb\\") && rel.ends_with(".ttpf") &&
              rel.find("\\.\\") == std::string::npos, f.file + ": unexpected pool path");
        files.push_back(std::move(f));
    }
    return files;
}

// The original ViceLine backup separates decoration shards 0-1 and 2-3.
// This mode never falls back to the active pool if a backup is missing.
static std::string read_original(const fs::path& data, const std::string& rel, StockPool& out) {
    const auto p = ascii_path(normalized(rel));
    const auto leaf = p.filename().string();
    const auto parent = p.parent_path().filename().string();
    if (parent == "peds" && leaf.starts_with("decorations_")) {
        const auto original = leaf.starts_with("decorations_0_") || leaf.starts_with("decorations_1_")
                                ? data / L"Collection" / L"original" : data / L"original";
        return read_stock_pool_file(original, leaf, out);
    }
    const auto history = data / L"Editor" / L"WorldHistory" / L"8FC66D895AA9D1DC434713F0";
    return read_stock_pool_file(history, parent + "-" + leaf, out);
}

static std::uint32_t word(const Record& rec, std::size_t pos) {
    std::uint32_t value;
    std::memcpy(&value, rec.data() + pos, 4);
    return value;
}
static void set_page(Record& rec, std::uint32_t page) {
    const auto value = (word(rec, 8) & ~0x1fffffu) | page;
    std::memcpy(rec.data() + 8, &value, 4);
}

// Independent size calculation from the VISE stream-texture Gfx10 layout.
// Includes packed small mips, 4 KiB and 64 KiB tiling, and BC block rounding.
static void check_layout(const DgtexItem& item) {
    const auto a = word(item.record, 0), b = word(item.record, 4);
    const unsigned mips = (a >> 28) + (b & 7u);
    const unsigned format = (b >> 3) & 127u;
    const unsigned tile = ((b >> 24) & 15u) == 0 ? 65536u : 4096u;
    const bool eight = format == 71 || format == 72 || format == 80 || format == 81;
    check(eight || format == 77 || format == 78 || format == 83 || format == 84 ||
          format == 95 || format == 96 || format == 98 || format == 99,
          item.file_name + ": unsupported BC format " + std::to_string(format));
    check(mips > 0 && tile == item.align, item.file_name + ": invalid mip count or alignment");
    const unsigned tile_y = tile == 65536 ? 64u : 16u;
    const unsigned tile_x = tile_y * (eight ? 2u : 1u);
    const unsigned tail_count = tile == 65536 ? 12u : 8u;
    unsigned across = ((a & 16383u) + 4u) / 4u;
    unsigned down = (((a >> 14) & 16383u) + 4u) / 4u;
    U64 bytes = 0;
    for (unsigned i = 0; i < mips; ++i) {
        if (mips > 1 && across <= tile_x / 2 && down <= tile_y && mips - i <= tail_count) {
            bytes += tile;
            break;
        }
        bytes += static_cast<U64>((across + tile_x - 1) / tile_x) * ((down + tile_y - 1) / tile_y) * tile;
        across = (across + 1u) / 2u;
        down = (down + 1u) / 2u;
    }
    check(item.data.size() == bytes, item.file_name + ": wrong tiled payload size, expected " +
          std::to_string(bytes) + ", found " + std::to_string(item.data.size()));
}

static void audit(const PoolPlan& plan, const StockPool& stock, const Entries& requested) {
    const auto& rel = plan.rel;
    check(plan.added == 0 && plan.replaced == requested.size() && plan.spans.size() == requested.size(),
          rel + ": skipped replacements or unexpected additions");
    check(plan.keys == stock.keys && plan.header == stock.header && plan.textures == stock.textures &&
          plan.chunk_count == stock.chunk_count && plan.etpf == stock.etpf &&
          plan.file_size == stock.file_size && plan.virtual_size == stock.virtual_size &&
          plan.stock_chunks == stock.chunks, rel + ": original directory metadata changed");
    check(plan.new_chunks.size() > stock.chunks.size() &&
          std::equal(stock.chunks.begin(), stock.chunks.end() - 1, plan.new_chunks.begin()),
          rel + ": preexisting chunks changed");

    auto expected_records = stock.records;
    U64 cursor = 0;
    std::size_t span_index = 0, chunk_index = stock.chunks.size() - 1;
    const auto next_chunk = [&](bool sentinel) {
        check(chunk_index < plan.new_chunks.size(), rel + ": missing chunk word");
        const auto w = plan.new_chunks[chunk_index++];
        constexpr U64 flags = (15ull << 26) | (0xfffull << 52);
        check((w & 0x3ffffffull) * 256 == stock.file_size + cursor &&
              ((w >> 30) & 0x3fffffull) * 4096 == stock.virtual_size + cursor &&
              (w & flags) == (sentinel ? stock.chunks.back() & flags : 0ull),
              rel + ": chunk address or flags mismatch");
    };
    for (const auto& [key, source] : requested) {
        const auto& item = *source;
        const auto where = std::lower_bound(stock.keys.begin(), stock.keys.end(), key);
        check(where != stock.keys.end() && *where == key, item.file_name + ": key missing in stock pool");
        const auto index = static_cast<std::size_t>(where - stock.keys.begin());
        Record original{};
        std::memcpy(original.data(), stock.records.data() + 16 * index, 16);
        set_page(original, 0);
        auto header = item.record;
        set_page(header, 0);
        if (original != header) {
            // ViceLine can explicitly change BC7_UNORM to BC7_UNORM_SRGB for
            // a print. All other bits of all four words still have to match.
            const auto old_fmt = (word(original, 4) >> 3) & 127u;
            const auto new_fmt = (word(header, 4) >> 3) & 127u;
            original[4] ^= 8u;
            check(normalized(rel).starts_with("data\\ttdb\\peds\\decorations_") &&
                  (old_fmt == 98 || old_fmt == 99) && (new_fmt == 98 || new_fmt == 99) &&
                  original == header, item.file_name + ": record/template mismatch at index " + std::to_string(index));
            std::cout << "BC7 decoration color space " << old_fmt << " -> " << new_fmt << " in "
                      << item.file_name << '\n';
        }
        check_layout(item);
        const auto& span = plan.spans[span_index++];
        const U64 va = stock.virtual_size + cursor;
        const U64 pad = (item.align - va % item.align) % item.align;
        if (pad != 0) {
            next_chunk(false);
            check(cursor + pad <= plan.region.size() &&
                  std::all_of(plan.region.data() + cursor, plan.region.data() + cursor + pad,
                              [](Byte value) { return value == 0; }), item.file_name + ": invalid alignment gap");
            cursor += pad;
        }
        check(span.at == cursor && span.key == key && span.size == item.data.size() &&
              span.at + span.size <= plan.region.size() &&
              std::equal(item.data.begin(), item.data.end(), plan.region.data() + cursor),
              item.file_name + ": planned bytes differ from the replacement");
        set_page(header, static_cast<std::uint32_t>((stock.virtual_size + cursor) / 4096));
        std::memcpy(expected_records.data() + 16 * index, header.data(), 16);
        for (const auto piece : item.pieces) {
            next_chunk(false);
            cursor += piece;
        }
        check(cursor == span.at + span.size, item.file_name + ": piece or span mismatch");
    }
    next_chunk(true);
    check(chunk_index == plan.new_chunks.size() && plan.region.size() == cursor &&
          plan.new_virtual_size == stock.virtual_size + cursor && plan.records == expected_records,
          rel + ": final chunk count, size or record mismatch");
    std::cout << rel << "  " << plan.replaced << " replacements, " << cursor << " bytes, "
              << stock.chunk_count << " -> " << plan.new_chunks.size() << " chunk words\n";
}

int wmain(int argc, wchar_t** argv) {
    try {
        if (argc < 3 || argc > 5 || (argc > 3 && std::wstring(argv[3]) != L"--baseline")) {
            std::cerr << "Usage: CheckTextures.exe <game-root> <dgtex-folder> [--baseline [ViceLine-Data]]\n";
            return 2;
        }
        const fs::path game(argv[1]);
        const fs::path baseline(argc == 5 ? argv[4] : L"D:\\ViceLine Studio\\Data");
        const bool originals = argc > 3;
        check(fs::is_directory(game / L"data" / L"ttdb"), "Game root has no data/ttdb");
        const auto files = load(fs::path(argv[2]));
        std::map<std::string, Entries> requested;
        for (const auto& f : files) {
            check(requested[normalized(f.item.pool_rel)].emplace(f.item.key, &f.item).second,
                  f.file + ": duplicate replacement for pool and key");
        }
        std::map<std::string, StockPool> stock;
        const StockPoolReader reader = [&](const std::string& rel, StockPool& out) {
            const auto err = originals ? read_original(baseline, rel, out) : read_stock_pool_file(game, rel, out);
            check(err.empty(), rel + ": " + err);
            stock.emplace(normalized(rel), out);
            return err;
        };
        std::vector<PoolPlan> plans;
        std::vector<std::string> logs;
        const auto error = plan_all(files, reader, plans, logs);
        for (const auto& line : logs) {
            if (line.find("skipped") != std::string::npos || line.find("NOT changing") != std::string::npos)
                throw std::runtime_error(line);
        }
        check(error.empty(), error);
        check(requested.size() == plans.size(), "One or more pools were omitted");
        std::size_t replacements = 0;
        for (const auto& plan : plans) {
            const std::string pool = normalized(plan.rel);
            audit(plan, stock.at(pool), requested.at(pool));
            replacements += plan.replaced;
            requested.erase(pool);
        }
        check(requested.empty() && replacements == expected_files, "Expected exactly 47 replacements");
        std::cout << "PASS VISE 0.9.9 " << (originals ? "ViceLine originals" : "game pools") << ": "
                  << replacements << " replaced, 0 added, 0 skipped, " << plans.size() << " pools\n";
        return 0;
    } catch (const std::exception& e) {
        std::cerr << "FAIL: " << e.what() << '\n';
        return 1;
    }
}
