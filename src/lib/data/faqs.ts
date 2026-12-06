export interface FAQItem {
  q: string;
  a: string;
}

// -------------------------------------------------------------
// 1. HOME PAGE FAQS (Optimized for 'exif editor' & 'photo metadata remover')
// -------------------------------------------------------------
export const homeFaqs: FAQItem[] = [
  {
    q: 'What makes this online EXIF editor safer than a traditional photo metadata remover?',
    a: 'Unlike cloud converters that upload your pictures to remote servers, our online EXIF editor and photo metadata remover operates 100% client-side inside your web browser. The engine inspects and strips sensitive metadata segments directly in volatile device RAM using HTML5 File APIs, so your personal photos never leave your device.'
  },
  {
    q: 'Can this EXIF editor and EXIF remover strip camera specs without reducing image quality?',
    a: 'Yes, completely. Our EXIF editor and photo metadata remover performs 100% lossless binary segment stripping on JPEG, PNG, and WebP files. Rather than recompressing pixels, it parses the file container and removes APP1 (EXIF & XMP), APP13 (IPTC), and metadata chunks while keeping exact pixel scan data and ICC color profiles intact.'
  },
  {
    q: 'How does an EXIF remover and photo metadata remover handle orientation on smartphone photos?',
    a: 'Smartphones commonly store photos in raw physical sensor layout and append an EXIF Orientation tag (tag 0x0112) instructing image viewers to rotate the photo. If a basic photo metadata remover simply deletes this tag, the photo displays sideways or upside down. Our EXIF remover uses hardware-accelerated image decoding to automatically normalize pixel orientation before stripping, guaranteeing that your cleaned photos display upright across every operating system, device, and browser.'
  },
  {
    q: 'Which image formats are supported by this free EXIF remover and photo metadata remover?',
    a: 'This free EXIF remover and photo metadata remover supports all standard digital photography formats including JPEG (.jpg, .jpeg), PNG (.png), and WebP (.webp). It targets and eliminates Exchangeable Image File Format tags (EXIF), Adobe Extensible Metadata Platform data (XMP), International Press Telecommunications Council records (IPTC), PNG text chunks (tEXt, zTXt, iTXt, tIME), and WebP RIFF metadata chunks.'
  },
  {
    q: 'Do I need to install software to run this online EXIF remover and photo metadata remover?',
    a: 'No installation, browser plugin, or account registration is ever required. You can access our online EXIF remover and photo metadata remover immediately on Windows, macOS, Linux, iPhone (iOS), and Android devices. Simply open the website, drag and drop your photos into the dropzone, click to strip metadata, and download your cleaned, privacy-verified files instantly.'
  },
  {
    q: 'How does an online EXIF remover compare to a desktop photo metadata remover utility?',
    a: 'While desktop software like ExifTool or commercial photo editors requires installation, terminal commands, or paid licenses, our online EXIF remover operates directly in your browser without setup. At the same time, unlike standard web tools, this browser-based photo metadata remover runs 100% locally on your machine, matching the privacy and speed of desktop software while offering instant cross-platform convenience.'
  },
  {
    q: 'Will using this EXIF remover and photo metadata remover strip color profiles or change image hues?',
    a: 'No. Our EXIF remover and photo metadata remover selectively targets diagnostic and descriptive metadata segments (APP1, APP13, XMP, IPTC) while strictly preserving ICC color profiles (APP2 markers in JPEG, iCCP in PNG). This guarantees that calibrated sRGB, Adobe RGB, or Display P3 color gamuts remain identical, with zero color shifting or washed-out tones.'
  },
  {
    q: 'Can this free EXIF remover and photo metadata remover handle photos taken with the latest iPhone and Android cameras?',
    a: 'Yes. Our free EXIF remover and photo metadata remover fully supports images captured by modern iOS and Android smartphones. Whether your device embeds HEIC-converted JPEGs, computational photography metadata, multi-camera lens profiles, or live location coordinates, our tool strips all embedded metadata cleanly while preserving visual fidelity.'
  },
  {
    q: 'Is this EXIF remover and photo metadata remover completely free for commercial and personal use?',
    a: 'Yes, 100% free with no hidden fees, subscriptions, or usage restrictions. You can use our EXIF remover and photo metadata remover for both personal privacy protection and commercial workflows, such as sanitizing client photos, catalog imagery, or real estate listings before publication.'
  },
  {
    q: 'Does this EXIF remover and photo metadata remover leave any hidden digital footprints or tracking tags?',
    a: 'No. Our EXIF remover and photo metadata remover does not inject proprietary watermarks, tracking comments, or vendor signatures into your output files. Once processed, your photos contain only the essential image container headers and raw pixel data, ensuring total anonymity and privacy.'
  }
];

export const homeFaqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  'mainEntity': homeFaqs.map((f) => ({
    '@type': 'Question',
    'name': f.q,
    'acceptedAnswer': {
      '@type': 'Answer',
      'text': f.a
    }
  }))
};

// -------------------------------------------------------------
// 2. EXIF REMOVER TOOL PAGE FAQS (5 Questions featuring 'exif remover' & 'photo metadata remover')
// -------------------------------------------------------------
export const exifRemoverFaqs: FAQItem[] = [
  {
    q: 'How does an online EXIF remover and photo metadata remover erase hidden camera tags?',
    a: 'An online EXIF remover and photo metadata remover inspects the low-level byte structure of digital image containers. In JPEG files, it locates markers 0xFFE1 (APP1 EXIF & XMP), 0xFFED (APP13 IPTC), and 0xFFFE (COM comments). In PNG files, it locates ancillary chunks like eXIf, tEXt, and tIME. In WebP files, it strips EXIF/XMP chunks and masks the VP8X container flags. By deleting these binary blocks without re-encoding pixel streams, hidden capture diagnostics are permanently purged.'
  },
  {
    q: 'Why should I use a dedicated photo metadata remover and EXIF remover before sharing pictures?',
    a: 'Every photo captured with modern cameras or smartphones embeds diagnostic capture data, including precise GPS coordinates, device serial numbers, focal lengths, timestamps, and editing history. Using a dedicated photo metadata remover and EXIF remover safeguards your physical security by ensuring that strangers, online buyers, or data scrapers cannot identify your home address, daily habits, or personal identities from the photos you post.'
  },
  {
    q: 'Does this EXIF remover and photo metadata remover delete copyright and IPTC information?',
    a: 'Yes. Our EXIF remover and photo metadata remover purges all three major metadata specifications: EXIF hardware parameters (camera make, model, lens, exposure), IPTC editorial tags (author byline, caption, copyright, licensing data), and Adobe XMP metadata (Photoshop edit history, Lightroom presets, unique document IDs). It cleans all descriptive and diagnostic tags in one single operation.'
  },
  {
    q: 'Is there a file size limit when using this EXIF remover and photo metadata remover?',
    a: 'Our browser-based EXIF remover and photo metadata remover comfortably handles individual photos up to 50 MB in size and batch queues up to 50 photos simultaneously. Because all processing executes in your device’s local browser memory, file handling speed is governed by your computer or phone hardware rather than slow internet upload bandwidth.'
  },
  {
    q: 'How can I verify that the EXIF remover and photo metadata remover cleaned all metadata?',
    a: 'Our application integrates an automated dual-engine verification report. After the EXIF remover and photo metadata remover strips all tags, our engine independently parses the resulting image binary using both exifr and native binary chunk readers. It verifies that zero GPS, camera, timestamp, or IPTC fields remain and displays an itemized before-and-after audit table. You can also independently verify the cleaned file via Windows File Properties or macOS Finder Inspector.'
  },
  {
    q: 'Can this EXIF remover and photo metadata remover clean metadata from screenshots and exported graphics?',
    a: 'Yes. In addition to camera photos, our EXIF remover and photo metadata remover effortlessly strips metadata from software screenshots, web graphics, and exported Photoshop or Canva designs. It purges Adobe XMP history, application signatures, software build numbers, and timestamp chunks embedded by graphic software.'
  },
  {
    q: 'Does using this EXIF remover and photo metadata remover affect the resolution or dimensions of my picture?',
    a: 'No. The EXIF remover and photo metadata remover leaves the physical pixel grid untouched. The width, height, aspect ratio, and dpi resolution remain exactly the same as the original capture. Only non-image metadata segments residing outside the pixel stream are removed.'
  },
  {
    q: 'Why does an in-browser EXIF remover provide better privacy than a cloud-based photo metadata remover?',
    a: 'A cloud-based photo metadata remover transfers your private pictures to a remote hosting facility, exposing your images to third-party server logs, potential breaches, and data aggregation. In contrast, our in-browser EXIF remover executes entirely inside your client browser, guaranteeing that neither the image nor its metadata ever travels across the network.'
  },
  {
    q: 'How does this EXIF remover and photo metadata remover treat embedded thumbnail images?',
    a: 'Digital cameras and smartphones frequently embed a secondary thumbnail image inside the EXIF APP1 header. Even if a user crops or edits the main photo, the thumbnail may reveal the unedited scene. Our EXIF remover and photo metadata remover purges the entire APP1 structure, completely deleting hidden embedded thumbnails.'
  },
  {
    q: 'Can I run this EXIF remover and photo metadata remover offline without an active internet connection?',
    a: 'Yes. Once the page assets are loaded in your browser, the client-side JavaScript engine executes autonomously. You can disconnect from the internet or switch to airplane mode, and the EXIF remover and photo metadata remover will continue to sanitize your images with full offline independence.'
  }
];

export const exifRemoverFaqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  'mainEntity': exifRemoverFaqs.map((f) => ({
    '@type': 'Question',
    'name': f.q,
    'acceptedAnswer': {
      '@type': 'Answer',
      'text': f.a
    }
  }))
};

// -------------------------------------------------------------
// 3. BATCH REMOVER TOOL PAGE FAQS (10 Questions pairing Primary & Secondary Keywords in Question)
// -------------------------------------------------------------
export const batchFaqs: FAQItem[] = [
  {
    q: 'How do I use a batch EXIF remover to remove metadata from photo albums?',
    a: 'To clean an entire photo collection, drag and drop up to 50 images into the batch EXIF remover dropzone or click to select multiple files from your folder. The queue displays thumbnails, file dimensions, and detected metadata indicators. Click “Remove EXIF & Metadata” to process the entire queue in parallel, then export all sanitized files bundled in a single organized ZIP archive.'
  },
  {
    q: 'Can this batch EXIF remover clear metadata from photo collections without losing resolution?',
    a: 'Yes. Our batch EXIF remover utilizes surgical binary segment excision for each image in the batch. By targeting only container markers (APP1, APP13, eXIf, tEXt, RIFF chunks) and leaving pixel scan segments (SOS) untouched, you clear metadata from photo files with zero re-encoding artifacts, zero compression loss, and 100% preservation of color fidelity.'
  },
  {
    q: 'How can I remove EXIF from multiple photos at once to scrub metadata from a folder of images?',
    a: 'Using our batch image metadata cleaner, open your photo folder, select up to 50 images, and drag them into the batch dropzone. The mass EXIF stripper cleans every photo sequentially in your browser without server uploads and packages them into a single ZIP file.'
  },
  {
    q: 'Can this batch photo cleaner bulk remove AI metadata from images generated by Stable Diffusion or Midjourney?',
    a: 'Yes. AI generators routinely embed prompts, seeds, model names, and workflow parameters inside PNG tEXt/iTXt/zTXt chunks and WebP XMP streams. Our bulk photo metadata remover strips all ancillary text and XMP metadata blocks while keeping PNG transparency and visual quality untouched.'
  },
  {
    q: 'Should e-commerce sellers use a lossless EXIF remover to strip metadata from product photos and clean client photos metadata?',
    a: 'Yes. Photographers and online stores routinely bulk strip EXIF data online before publishing Shopify catalogs or sending client deliverables. Removing studio camera serials, editing history, and shoot locations protects privacy without recompressing product imagery.'
  },
  {
    q: 'Does this batch EXIF remover act as a bulk image metadata remover for JPEG and PNG formats?',
    a: 'Yes. The batch engine features dynamic MIME and magic-byte autodetection. When acting as a bulk image metadata remover, the engine dynamically applies the correct parser—JFIF APP-marker stripping for JPEG, chunk filtering for PNG, and RIFF container slicing for WebP—seamlessly across mixed file types in your queue.'
  },
  {
    q: 'How do I remove EXIF data and erase EXIF data from iPhone portrait batches?',
    a: 'When you remove EXIF data and erase EXIF data from iPhone portrait batches, our engine detects non-standard orientation flags (tag 0x0112) and automatically normalizes the physical pixel dimensions using hardware-accelerated image decoding so that every photo in your batch stays properly oriented when metadata is stripped.'
  },
  {
    q: 'Why is a client-side batch EXIF remover safer than an online photo metadata remover that uploads files?',
    a: 'Traditional bulk strippers require you to upload archives to a remote web server where files are cached on remote hard drives, vulnerable to logging and leaks. Our client-side batch EXIF remover keeps all photos inside your browser’s sandboxed memory, ensuring your private image batches never touch the internet.'
  },
  {
    q: 'Does the batch EXIF remover delete image metadata including GPS coordinates and camera serials?',
    a: 'Yes. The batch EXIF remover excises the entire metadata header across all queued images, deleting GPS coordinates, altitude, compass directions, camera serial numbers, lens IDs, exposure settings, timestamps, and IPTC creator fields.'
  },
  {
    q: 'Can I remove EXIF data and clear metadata from photo galleries before posting online?',
    a: 'Yes. Before uploading photo galleries to social networks, classified ads, or public cloud drives, use our tool to remove EXIF data and clear metadata from photo files. Once processed, click “Download All (ZIP)” to save all sanitized photos ready for safe online sharing.'
  },
  {
    q: 'Can I use this batch EXIF remover to remove metadata from photo folders before sending client deliverables?',
    a: 'Yes. Professional photographers, real estate agents, and digital agencies regularly use our batch EXIF remover to remove metadata from photo folders prior to client handover. It strips proprietary camera serials, lens calibrations, and client shooting locations in seconds.'
  },
  {
    q: 'How does the batch EXIF remover clear metadata from photo sets containing both portrait and landscape shots?',
    a: 'When you use the batch EXIF remover to clear metadata from photo sets with mixed orientations, the engine inspects each image’s EXIF Orientation flag (0x0112). It losslessly normalizes the pixel matrix before removing headers, ensuring portrait and landscape photos remain upright.'
  },
  {
    q: 'How to remove EXIF data in bulk using this picture metadata remover without memory leaks?',
    a: 'Our picture metadata remover processes large image queues in asynchronous microtasks using native HTML5 ArrayBuffers. Memory allocations are promptly garbage-collected after each image is cleansed, enabling you to remove EXIF data in bulk across multiple sessions without browser slowdown.'
  },
  {
    q: 'Does the batch EXIF remover delete image metadata while generating a single organized ZIP file?',
    a: 'Yes. Once the batch EXIF remover processes your files to delete image metadata, it compresses all sanitized images into a single structured ZIP file in client memory. You can download the entire archive with a single click, keeping your original filenames intact with a sanitized prefix.'
  },
  {
    q: 'Can I remove EXIF data and erase EXIF data from RAW photos exported as JPEGs using the batch tool?',
    a: 'Yes. When editing RAW images in Lightroom or Capture One and exporting them as JPEGs, extensive software development history, camera profiles, and preset metadata are embedded. Our batch tool lets you remove EXIF data and erase EXIF data from all exported JPEGs in one rapid pass.'
  }
];

export const batchFaqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  'mainEntity': batchFaqs.map((f) => ({
    '@type': 'Question',
    'name': f.q,
    'acceptedAnswer': {
      '@type': 'Answer',
      'text': f.a
    }
  }))
};

// -------------------------------------------------------------
// 4. GPS REMOVER TOOL PAGE FAQS (10 Questions pairing Primary & Secondary Keywords in Question)
// -------------------------------------------------------------
export const gpsFaqs: FAQItem[] = [
  {
    q: 'How do I use a geotag remover to delete GPS data from image files?',
    a: 'To delete GPS data from image files and strip location from picture uploads, drop your photos into our free online geo tag tool above. The browser engine locates the GPS sub-IFD within EXIF/XMP headers and permanently removes latitude, longitude, and altitude locally with zero server uploads.'
  },
  {
    q: 'How do I remove location from iPhone photo or remove GPS from Android photo files privately?',
    a: 'Open this Remove GPS from Photo Free Online page in Safari on iOS or Chrome on Android, select pictures from your camera roll, and click Clean. Our geotag remover deletes Apple and Android GPS coordinates while normalizing smartphone portrait orientation automatically.'
  },
  {
    q: 'How can I remove location from Windows photo files without using File Explorer properties?',
    a: 'While Windows Properties can fail on PNG or WebP metadata and strip slowly one by one, you can drag photos from Windows File Explorer directly into our online geo tag tool to remove geotag from photo batches losslessly and verify that zero coordinates remain.'
  },
  {
    q: 'Can I remove GPS location from photos and erase EXIF data before uploading to classifieds?',
    a: 'Yes. Before uploading item photos to Craigslist, Facebook Marketplace, or OfferUp, you should remove GPS location from photos and erase EXIF data. This prevents buyers or strangers from discovering your residential street address, driveway, or garage location.'
  },
  {
    q: 'Why should I remove GPS data from photos and strip geotags from photos taken with smartphones?',
    a: 'Smartphones automatically record high-precision satellite coordinates accurate to within 3 to 5 meters. If you do not remove GPS data from photos and strip geotags from photos, anyone who saves your picture can paste the coordinates into mapping software to see your exact physical location.'
  },
  {
    q: 'Does this tool remove EXIF data and delete image metadata like altitude and compass bearings?',
    a: 'Yes. Our tool removes EXIF data and deletes image metadata across all location components: GPSLatitude, GPSLongitude, GPSAltitude, GPSImgDirection (compass bearing), GPSSpeed, GPSMapDatum, and GPSDateStamp, preventing 3D trajectory tracking.'
  },
  {
    q: 'How do I remove location data from pictures and erase EXIF data from my camera roll?',
    a: 'You can remove location data from pictures and erase EXIF data directly from your smartphone browser (Safari on iPhone or Chrome on Android). Tap “Select Photos from Device”, pick photos from your camera roll, strip metadata, and download sanitized copies back to your device.'
  },
  {
    q: 'Will this tool remove GPS data from photos and delete image metadata on both iOS and Android?',
    a: 'Yes. Whether your photos originate from an Apple iPhone (iOS), Samsung Galaxy, Google Pixel, or a digital SLR camera with a GPS module, our engine parses all standard EXIF GPS tags across any operating system directly within your web browser.'
  },
  {
    q: 'How does a private picture metadata remover remove GPS data from photos losslessly?',
    a: 'Our picture metadata remover navigates the binary container stream to the APP1 header, cuts out the GPS sub-IFD binary block, and rewrites the container losslessly. It avoids canvas recompression, keeping your original image pixels, sharpness, and color gamut completely unaltered.'
  },
  {
    q: 'Can I remove EXIF data and strip geotags from photos in batch before sending attachments?',
    a: 'Yes. You can drop up to 50 photos into our tool at once to remove EXIF data and strip geotags from photos simultaneously. After batch sanitization, download all cleaned photos in a single ZIP archive, ensuring your email attachments and messages are safe from geotag tracking.'
  },
  {
    q: 'How can I remove GPS data from photos and clear metadata from photo files before selling items online?',
    a: 'Before listing items on peer-to-peer marketplaces, use our tool to remove GPS data from photos and clear metadata from photo files. This guarantees that buyers and scammers cannot extract latitude and longitude coordinates pointing to your residence or storage unit.'
  },
  {
    q: 'Does this tool remove GPS data from photos and strip geotags from photos taken with drone cameras?',
    a: 'Yes. Aerial drone cameras (such as DJI or Autel) embed detailed GPS latitude, longitude, flight altitude, and gimbal direction in every capture. Our engine enables you to remove GPS data from photos and strip geotags from photos, shielding your exact flight location and private property views.'
  },
  {
    q: 'Why should I remove location data from pictures and remove EXIF data before sharing family photos?',
    a: 'Photos of family members and children often contain precise satellite geotags revealing schools, playgrounds, and home addresses. Taking a moment to remove location data from pictures and remove EXIF data ensures that predatory scrapers and unauthorized third parties cannot discover your family’s routine locations.'
  },
  {
    q: 'How does an in-browser picture metadata remover remove GPS data from photos without altering coordinates in originals?',
    a: 'Our browser-based picture metadata remover operates strictly on local file copies in memory. When you remove GPS data from photos, it outputs a newly sanitized file with stripped coordinates, leaving your original camera roll or source photos untouched and safe on your device.'
  },
  {
    q: 'Can I erase EXIF data and delete image metadata from photos taken with DSLR GPS accessories?',
    a: 'Yes. Whether your DSLR utilizes an external hot-shoe GPS receiver or built-in satellite receiver, our tool allows you to erase EXIF data and delete image metadata, eliminating NMEA data strings, satellite count, and timestamp sync records completely.'
  }
];

export const gpsFaqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  'mainEntity': gpsFaqs.map((f) => ({
    '@type': 'Question',
    'name': f.q,
    'acceptedAnswer': {
      '@type': 'Answer',
      'text': f.a
    }
  }))
};

// -------------------------------------------------------------
// 5. PDF METADATA REMOVER FAQS (11 Required Questions)
// -------------------------------------------------------------
export const pdfFaqs: FAQItem[] = [
  {
    q: 'Why remove PDF metadata?',
    a: 'PDF files routinely embed hidden diagnostic details inside their Document Information Dictionary and XMP XML metadata streams, including the author name, company username, software title (such as Microsoft Word or Adobe Acrobat), exact creation timestamps, and revision dates. Removing PDF metadata protects your personal identity, shields internal business workflows before sending proposals or reports, and reduces unnecessary file header bloat prior to public distribution.'
  },
  {
    q: 'Is it possible to remove metadata from a PDF?',
    a: 'Yes. Using a client-side PDF metadata remover, you can delete both the legacy Document Information Dictionary (/Info) and XML-based XMP metadata streams (/Metadata), as well as private Adobe PieceInfo dictionaries, directly in your browser. Our tool performs a full non-incremental PDF rewrite so deleted metadata entries are excluded from the cross-reference table while pages, text, links, and layout remain intact.'
  },
  {
    q: 'Is it legal to remove metadata?',
    a: 'In most personal and routine business privacy contexts—such as removing your personal username from a resume, whitepaper, or public brochure—stripping metadata is completely legal. However, legality depends on context and applicable rules: removing or altering metadata to conceal document tampering in legal discovery, regulatory audits, tax filings, academic integrity reviews, or court-ordered evidence preservation may violate laws, contracts, or compliance obligations.'
  },
  {
    q: 'What is the best metadata remover?',
    a: 'The best PDF metadata remover depends on whether you prioritize offline security, speed, or zero-setup convenience. Traditional desktop tools like ExifTool or Adobe Acrobat Pro work well offline but require installation or paid licenses. Our free browser-based PDF Metadata Remover runs 100% locally in your browser via Web Workers without uploading files to external servers, giving Windows, Mac, and Linux users desktop-grade privacy with instant before-and-after verification.'
  },
  {
    q: 'Can PDF metadata be altered?',
    a: 'Yes. Standard PDF descriptive metadata fields such as Title, Author, Subject, Creator, Producer, CreationDate, and ModDate are plain container entries rather than cryptographically locked data—unless the PDF is protected by an owner password or sealed with a digital signature. Because descriptive metadata can be freely modified or erased, metadata alone should never be treated as tamper-proof proof of origin or date.'
  },
  {
    q: 'What happens if I delete metadata?',
    a: 'Deleting PDF metadata removes hidden descriptive tags like author name, creator application, keywords, timestamps, and XMP XML blocks without altering visible page content, fonts, hyperlinks, or formatting. Two important exceptions apply: deleting metadata in a digitally signed PDF modifies the document bytes and invalidates the signature, and removing optional accessibility tags such as document language (/Lang) can reduce screen-reader usability if opted into.'
  },
  {
    q: 'Can someone tell if you altered a PDF?',
    a: 'Removing metadata does not guarantee that a document cannot be identified as modified. Forensic analysts and specialized inspection tools look beyond descriptive fields: they examine internal PDF object structure, font subset prefixes, producer footprints, compression patterns, and whether an expected original signature or institutional header is missing. Furthermore, if a cleaned PDF is compared against a previously shared copy or digital signature hash, any modification is immediately detectable.'
  },
  {
    q: 'How to check if someone edited a PDF?',
    a: 'To check for signs of PDF editing, inspect both metadata and internal structure: review Document Properties (Creator, Producer, CreationDate vs. ModDate mismatch), check whether a digital signature panel reports invalidation or post-signature updates, inspect raw XMP history (xmpMM:History) if retained, and examine PDF bytes for multiple %%EOF trailer markers indicating incremental saves, inconsistent font embedding, or mismatched object compression across pages.'
  },
  {
    q: 'Can PDF edit history be seen?',
    a: 'Sometimes, yes. Many PDF editors save changes using incremental updates—appending modified objects and a new %%EOF marker to the end of the file rather than rewriting from scratch. In those files, earlier object versions and prior metadata states may still reside in previous byte sections of the file. Performing a full non-incremental PDF rewrite discards unreachable prior Info and XMP revisions, though complex XMP revision logs or embedded attachments should always be inspected separately.'
  },
  {
    q: 'Can ChatGPT analyse a PDF?',
    a: 'Yes, when file upload and document analysis features are enabled, ChatGPT can read uploaded PDF text, summarize contents, extract tables, and inspect any plain-text metadata or fields that its parser exposes. However, ChatGPT file analysis is not forensic document authentication: it cannot inspect low-level cross-reference byte offsets, verify cryptographic certificate chains, or definitively prove whether a PDF was forged or altered.'
  },
  {
    q: 'Can AI detect an edited PDF?',
    a: 'No AI model can reliably establish PDF authenticity or detect edits merely from visual appearance or surface metadata alone. While AI assistants can highlight obvious textual inconsistencies, font mismatches, or contradictory timestamps if pointed to them, reliable document authentication requires deterministic digital signature verification, cryptographic hashes, and low-level PDF binary forensics rather than probabilistic AI guesses.'
  }
];

// -------------------------------------------------------------
// 6. VIDEO METADATA REMOVER FAQS (12 Required Questions)
// -------------------------------------------------------------
export const videoFaqs: FAQItem[] = [
  {
    q: 'How to remove metadata from video?',
    a: 'To remove metadata from a video safely without quality loss, use a container-level video metadata remover that strips descriptive header atoms without re-encoding video or audio streams. With our browser-based Video Metadata Remover, drop an MP4, MOV, MKV, WebM, or AVI file into the queue, review the detected GPS coordinates, dates, and software tags, and click Remove Video Metadata to export a verified clean copy locally.'
  },
  {
    q: 'How to erase metadata from video?',
    a: 'You can erase metadata from a video on Mac, Windows, or mobile directly in your browser by uploading the file into our local Web Worker scrubber. The tool strips ISO BMFF metadata atoms (udta, meta, ilst, QuickTime GPS keys, XMP, and mvhd/tkhd/mdhd timestamps) in MP4/MOV, EBML Info/Tags in MKV/WebM, and RIFF INFO/IDIT chunks in AVI, overwriting or removing those metadata blocks while keeping encoded media streams untouched.'
  },
  {
    q: 'How to edit video metadata?',
    a: 'Editing video metadata (changing Title, Artist, Comment, or Creation Date rather than erasing it) can be done on desktop using tools like FFmpeg (-metadata title="..."), Apple QuickTime / Finder utilities, VLC media information panels, or MP4Box. Our online tool focuses strictly on privacy cleaning—erasing identifying timestamps, GPS tags, and software signatures—rather than authoring new metadata tags.'
  },
  {
    q: 'How can I remove video metadata?',
    a: 'The fastest way without installing desktop software is to process your video inside a zero-upload browser utility. Open our Video Metadata Remover, select one or multiple MP4, MOV, MKV, WebM, or AVI files, inspect the stream properties and hidden tags, and click Remove Video Metadata. Everything runs in local browser memory using streaming Blob slices, and you can download individual videos or a combined ZIP archive.'
  },
  {
    q: 'Can ChatGPT remove people from videos?',
    a: 'No. ChatGPT is a conversational AI model and cannot edit video frames, mask faces, or remove people from video files, nor can metadata removal alter visible people, objects, or audio inside a video. Removing metadata only strips non-visual header information such as GPS coordinates, camera model, and creation dates; removing people from video footage requires dedicated video editing or rotoscoping software.'
  },
  {
    q: 'How to remove photo and video metadata?',
    a: 'Photo and video metadata use completely different container structures: photos store EXIF, IPTC, and XMP inside JPEG APP segments or PNG/WebP chunks, whereas videos store QuickTime/iTunes atoms (udta/meta/ilst), Matroska EBML Tags, or RIFF INFO chunks. On exifremoveronline.com, use our Image EXIF Remover for JPEG/PNG/WebP photos and our dedicated Video Metadata Remover for MP4, MOV, MKV, WebM, and AVI clips.'
  },
  {
    q: 'Can you pull metadata from a video?',
    a: 'Yes. Anyone who receives an uncleaned video file can inspect its container metadata using built-in OS tools (like Windows File Properties or macOS Get Info) or inspect deeper atoms with free utilities like MediaInfo, ffprobe, ExifTool, or our browser-based inspection queue. Smartphone clips in particular often reveal exact GPS latitude/longitude coordinates, phone model, OS version, and local recording timestamps.'
  },
  {
    q: 'How can I check the details of a video?',
    a: 'You can check technical stream details (video codec, resolution, frame rate, aspect ratio, rotation, audio sample rate, channels) alongside descriptive metadata directly by dropping a video into our Video Metadata Remover queue. Before cleaning even begins, the local parser scans the container header in milliseconds and displays both stream specs and hidden metadata tags.'
  },
  {
    q: 'How do I view metadata?',
    a: 'On Windows, right-click a file, select Properties, and open the Details tab. On macOS, select the file and press Command+I (Get Info) or run mdls in Terminal. For comprehensive technical inspection—including hidden QuickTime ISO-6709 GPS coordinates, XMP blocks, and Matroska XML tags—drag the file into our browser inspector or run ExifTool / ffprobe locally.'
  },
  {
    q: 'Can anyone see photo metadata?',
    a: 'Whether someone can see metadata depends on both the file and how it is shared. Major social platforms like Instagram or X often strip EXIF during server recompression, but sharing original photos or videos over email, messaging apps (as Documents/Files), cloud drives, AirDrop, or online classifieds frequently preserves full GPS and camera metadata so anyone downloading the file can read it.'
  },
  {
    q: 'What is an example of metadata?',
    a: 'Common examples of video metadata include a smartphone GPS location string like "+37.3318-122.0312/" stored in a QuickTime com.apple.quicktime.location.ISO6709 atom, device tags like "Apple iPhone 15 Pro" and "iOS 18.1", encoder signatures like "Lavf60.16.100", creation timestamps ("2026-08-14 19:22:05 UTC"), copyright notices, and embedded title or comment strings.'
  },
  {
    q: 'How to see metadata in Google?',
    a: 'Google services and tools do not provide a universal built-in method for viewing every container-level video metadata tag. While Google Photos displays basic captured date, filename, resolution, and approximate map location (when EXIF/QuickTime location exists), and Google Drive shows basic file properties, viewing raw encoder strings, XMP streams, or custom atoms requires downloading the file and using a dedicated container inspector like ours or ffprobe.'
  }
];

// Legacy aliases for backward compatibility
export const faqs = homeFaqs;
export const faqSchema = homeFaqSchema;
