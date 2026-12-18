// Formatters
var displayTypeFormat = function(colNumber, row){
    var col = $('td:eq('+colNumber+')', row),
        status = col.text();
    status = status == 1 ? i18n.t('displays_info.external') : //ex
    (status == '0' ? i18n.t('displays_info.internal') : '')
    col.text(status)
}

var vendorFormat = function(colNumber, row){
    // Translating vendors column
    // Vendor codes are EDID manufacturer IDs (hex values)
    // Reliable sources for vendor code verification:
    // - Linux Hardware EDID Repository: https://github.com/linuxhw/EDID
    // - Hardinfo2 EDID vendor codes: https://github.com/lpereira/hardinfo2 (deps/sysobj_early/edid.c)
    // - VESA DisplayID Standard (official EDID vendor ID registry)
    // - edid-decode tool source: https://git.linuxtv.org/edid-decode.git
    var col = $('td:eq('+colNumber+')', row),
        vendor = col.text();
    col.text(display_vendors[vendor] || vendor);

}

var naSerialFormat = function(colNumber, row){
    // Blank n/a display serial numbers
    var col = $('td:eq('+colNumber+')', row),
        naserial = col.text();
    naserial = naserial == 'n/a' ? '' :
    (naserial === ' ' ? '' : naserial)
    col.text(naserial)
}

var manufacturedFormat = function(colNumber, row){
    // Format manufactured from unix to human friendly and the title to relative
    var col = $('td:eq('+colNumber+')', row),
        date = col.text();
    if(moment(date, 'YYYY-W', true).isValid() && date.toLowerCase().indexOf("model") === -1)
    {
        var formatted='<time title="'+ moment(date, 'YYYY-W').fromNow() + '" </time>' + moment(date, 'YYYY-W').format("MMMM Do, YYYY");
        col.html(formatted);
    } else if (date) {
        col.text(date)
    }
}

// Filters
var displayTypeFilter = function(colNumber, d){
    // Look for 'external' keyword
    if(d.search.value.match(/^external$/))
    {
        // Add column specific search
        d.columns[colNumber].search.value = '= 1';
        // Clear global search
        d.search.value = '';
    }

    // Look for 'internal' keyword
    if(d.search.value.match(/^internal/))
    {
        // Add column specific search
        d.columns[colNumber].search.value = '= 0';
        // Clear global search
        d.search.value = '';
    }
}

// Widget search_component "online = 0|1" (spaces — rewrite before multi-term OR)
var displaysOnlineFilter = function(colNumber, d){
    if(d.search.value.match(/^online = 0$/))
    {
        d.columns[colNumber].search.value = '= 0';
        d.search.value = '';
    }
    if(d.search.value.match(/^online = 1$/))
    {
        d.columns[colNumber].search.value = '= 1';
        d.search.value = '';
    }
}

var vendorFilter = function(colNumber, d){
    // Get search value and convert to lowercase for case-insensitive matching
    var searchValue = d.search.value.trim();
    if(!searchValue) return;
    
    // IMPORTANT: Only intercept if search is clearly a single vendor identifier
    // Don't interfere with multi-word searches or searches that might match other columns
    
    // Check if search value looks like a vendor code (hex) - 2-4 hex characters
    // ONLY process if the search is ONLY a hex code (no other characters)
    var isHexCode = /^[0-9a-f]{2,4}$/i.test(searchValue);
    
    if(isHexCode) {
        // If search value looks like a vendor code (hex), search directly
        // Backend uses exact match (=) for column searches without wildcards
        d.columns[colNumber].search.value = searchValue;
        d.search.value = '';
        return;
    }
    
    // For vendor names, ONLY process if:
    // 1. Search is a single word (no spaces, no special chars that suggest it's a model)
    // 2. Search is short (likely a vendor name, not a model number)
    // 3. Search exactly matches a known vendor name (not partial)
    
    // Skip if contains spaces, numbers mixed with letters (like "U2422HE"), or special chars
    if(/\s/.test(searchValue) || /\d/.test(searchValue) || /[^a-z0-9]/i.test(searchValue)) {
        // Contains spaces, numbers, or special chars - likely not a vendor name search
        return;
    }
    
    // Only process short searches (vendor names are typically short)
    if(searchValue.length > 15) return; // Too long to be a vendor name
    
    // Create reverse lookup: vendor name to code(s)
    var vendorNameToCodes = {};
    for(var code in display_vendors) {
        var name = display_vendors[code].toLowerCase();
        // Remove asterisk from unverified vendors for matching
        name = name.replace(/\*$/, '');
        if(!vendorNameToCodes[name]) {
            vendorNameToCodes[name] = [];
        }
        vendorNameToCodes[name].push(code);
    }
    
    // Check if search value EXACTLY matches a vendor name (case-insensitive)
    var searchLower = searchValue.toLowerCase();
    var matchingCodes = [];
    
    // Only do exact match - don't do partial matching to avoid interfering with normal searches
    if(vendorNameToCodes[searchLower]) {
        matchingCodes = vendorNameToCodes[searchLower];
    }
    
    // If we found matching vendor codes, search for them
    if(matchingCodes.length > 0) {
        // Remove duplicates
        matchingCodes = matchingCodes.filter(function(value, index, self) {
            return self.indexOf(value) === index;
        });
        
        // If only one code, use exact match
        if(matchingCodes.length === 1) {
            d.columns[colNumber].search.value = matchingCodes[0];
            d.search.value = '';
        } else {
            // Multiple codes - use the first one
            // TODO: Backend would need to support OR logic for multiple vendor codes
            d.columns[colNumber].search.value = matchingCodes[0];
            d.search.value = '';
        }
    }
    // If no match, don't interfere - let normal search work across all columns
}

var uiResolutionFilter = function(colNumber, d){
    // UI widget hashes keep spaces (e.g. "2560 x 1440"); compact 2560x1440 is for native.
    var searchValue = String(d.search.value || '').trim().replace(/^"|"$/g, '');
    if(searchValue && /^\d+\s+x\s+\d+/i.test(searchValue)) {
        var match = searchValue.match(/(\d+)\s*x\s*(\d+)/i);
        // Tablequery: % triggers LIKE (matches spaced or compact DB values)
        d.columns[colNumber].search.value = match ? (match[1] + '%' + match[2]) : searchValue;
        d.search.value = '';
    }
}

var nativeResolutionFilter = function(colNumber, d){
    // Native widget API compacts to 2560x1440 (no spaces) for single-term listing hashes.
    var searchValue = String(d.search.value || '').trim().replace(/^"|"$/g, '');
    if(searchValue && /^\d+x\d+$/i.test(searchValue)) {
        var match = searchValue.match(/^(\d+)x(\d+)$/i);
        d.columns[colNumber].search.value = match[1] + '%' + match[2];
        d.search.value = '';
    }
}

// Lookup table for display vendors
// Vendor codes are EDID manufacturer IDs (hex values)
// Reliable sources for vendor code verification:
// - Linux Hardware EDID Repository: https://github.com/linuxhw/EDID
// - Hardinfo2 EDID vendor codes: https://github.com/lpereira/hardinfo2 (deps/sysobj_early/edid.c)
// - VESA DisplayID Standard (official EDID vendor ID registry)
// - edid-decode tool source: https://git.linuxtv.org/edid-decode.git
// 
// Unverified vendor codes are marked with an asterisk (*) and should be verified
// before removing the asterisk. Unverified codes are based on common patterns
// but may not be 100% accurate.
var display_vendors = {
    "472": "Acer",
    "6161706c": "AirPlay",
    "5e3": "AOC",
    "610": "Apple",
    "24d3": "ASK Proxima",
    "469": "Asus",
    "6b3": "Asus",
    "68c": "Atlona",
    "9d1": "BenQ",
    "2301": "Blackmagic Design",
    "2247": "Bush",
    "c87": "Christie",
    "e11": "Compaq",
    "d82": "CompuLab",
    "ca9": "Crestron",
    "20e3": "CRUA",
    "10ac": "Dell",
    "1263": "Digital Dream Co. Europe",
    "15c3": "Eizo",
    "4ca3": "Epson",
    "170e": "Extron",
    "1ab3": "Fujitsu",
    "7fff": "Haier",
    "2264": "HannsG",
    "22f0": "HP",
    "220e": "HP",
    "511": "HP",
    "22f6": "Huawei",
    "2034": "Huion",
    "1203": "IC Intracom",
    "26cd": "iiyama",
    "6474": "InnoView",
    "4249": "Insignia",
    "859": "Insignia",
    "25d8": "KanexPro",
    "2db2": "Kramer Electronics",
    "4193": "Kwumsy",
    "1358": "KYY",
    "3023": "LaCie",
    "30ae": "Lenovo",
    "1e6d": "LG",
    "9e6d": "LG",
    "55a3": "LG",
    "328d": "Logitech",
    "3698": "Matrox",
    "34a4": "Medion",
    "34ac": "Mitsubishi",
    "3669": "MSI",
    "38a3": "NEC",
    "3dce": "ONN",
    "3e8d": "Optoma",
    "34a9": "Panasonic",
    "6318": "Panasonic",
    "410c": "Philips",
    "41d2": "Planar",
    "4c2d": "Samsung",
    "4e14": "Sceptre",
    "4d10": "Sharp",
    "4c49": "SMART Technologies",
    "4dd9": "Sony",
    "5262": "Toshiba",
    "5a63": "ViewSonic",
    "a8c": "Vivo",
    "10cc": "Vivo",
    "593a": "Vizio",
    "5c23": "Wacom",
    "5c85": "Westinghouse",
    // Additional vendor codes - unverified (marked with *)
    "20a3": "Acer*",
    "3674": "Acer*",
    "58b3": "Acer*",
    "4a8b": "Acer*",
    "2685": "Acer*",
    "25cf": "Acer*",
    "5873": "Acer*",
    "48f4": "Acer*",
    "1c54": "Acer*",
    "1ee4": "Acer*",
    "4954": "Acer*",
    "54e4": "Acer*",
    "d33": "Acer*",
    "4e8b": "Acer*",
    "4f2e": "Acer*",
    "2a59": "Acer*",
    "4f4": "Acer*",
    "5e78": "Acer*",
    "2163": "Acer*",
    "370c": "Acer*",
    "30e9": "Eizo*",
    "4d79": "Eizo*",
    "5e74": "Eizo*"
}
