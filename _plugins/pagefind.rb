# Site search with Pagefind (https://pagefind.app). Free, runs at build time, no server and no account.
#
# 1. While pages render, mark what to index: the <main> of every page that is not noindex
#    (front matter `noindex: true` or a robots noindex meta tag, like 404.html).
#    Forms inside <main> are skipped so their choices do not show up as search results.
# 2. After the site is written, Pagefind reads _site and writes the search index to _site/pagefind/.
#
# If Node.js (npx) is missing or Pagefind fails, the build still finishes. The search page then says
# search could not be loaded and points to the guides and FAQ. Set PAGEFIND=0 to skip step 2.

PAGEFIND_VERSION = "1.6.0"

Jekyll::Hooks.register [:pages, :documents], :post_render do |page|
  next unless page.output_ext == ".html"
  next if page.data["noindex"]
  html = page.output
  next if html =~ /<meta name="robots" content="noindex/
  next unless html.include?('<main id="main"')
  html = html.sub('<main id="main"', '<main id="main" data-pagefind-body')
  html = html.gsub(/<form(?=[\s>])/, '<form data-pagefind-ignore="all"')
  page.output = html
end

Jekyll::Hooks.register :site, :post_write do |site|
  next if ENV["PAGEFIND"] == "0"
  cmd = ["npx", "--yes", "pagefind@#{PAGEFIND_VERSION}", "--site", site.dest, "--silent"]
  # Give up after 5 minutes so a stuck download cannot hold the whole build.
  cmd = ["timeout", "300", *cmd] if system("command -v timeout > /dev/null 2>&1")
  ok = begin
    system(*cmd)
  rescue StandardError => e
    Jekyll.logger.warn "Pagefind:", e.message
    false
  end
  if ok
    Jekyll.logger.info "Pagefind:", "search index written to #{File.join(site.dest, 'pagefind')}"
  else
    Jekyll.logger.warn "Pagefind:", "search index not built; the search page will show its fallback message"
  end
end
