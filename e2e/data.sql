-- What the browser tests expect: 22 projects with their drawings, one tagline, saved GitHub numbers and a
-- portrait from this server. Run it after the seed, on a throwaway database only.
do $$
begin
  if current_database() not like 'zz\_dummy%' then
    raise exception 'This data is only for a database with the name zz_dummy_...';
  end if;
end $$;

update taglines set active = false;
insert into taglines (text, active) values ('Ideate, build, and ship', true);
update profile set avatar_url = '/images/nikhil.png';

insert into projects (repo, title, tags, featured, "order", art) values
  ('keepwake', 'keepwake', '["CLI","macOS","Linux","Windows"]', true, 0, 'keepwake'),
  ('siphon', 'siphon', '[]', true, 1, 'siphon'),
  ('mcp-vitest', 'mcp-vitest', '[]', true, 2, 'mcp-vitest'),
  ('ai-sdk-threads', 'ai-sdk-threads', '[]', true, 3, 'ai-sdk-threads'),
  ('cloudinary-dart', 'cloudinary', '["Flutter","SDK","Upload"]', true, 4, 'cloudinary-dart'),
  ('flutter_carousel_widget', 'flutter_carousel_widget', '[]', true, 5, 'flutter_carousel_widget'),
  ('get_time_ago', 'get_time_ago', '[]', true, 6, 'get_time_ago'),
  ('social-media-app-flutter', 'social-media-app-flutter', '[]', true, 7, 'social-media-app-flutter'),
  ('portfolio-nextjs', 'Portfolio', '["Next.js","PostgreSQL","Admin panel"]', false, 8, 'portfolio-nextjs'),
  ('github-analytics', 'GitHub Analytics', '["Dashboard"]', false, 9, 'github-analytics'),
  ('LearnBook', 'LearnBook', '["AI","Flashcards","Quizzes"]', false, 10, 'LearnBook'),
  ('nixlab-web-nextjs', 'NixLab Website', '["Next.js"]', false, 11, 'nixlab-web-nextjs'),
  ('social-media-api-nodejs', 'social-media-api-nodejs', '[]', false, 12, 'social-media-api-nodejs'),
  ('github-profile-trophy', 'GitHub Profile Trophy', '["SVG","Redis"]', false, 13, 'github-profile-trophy'),
  ('github-readme-stats', 'GitHub Readme Stats', '["WakaTime","Self-hosted"]', false, 14, 'github-readme-stats'),
  ('github-readme-streak-stats', 'GitHub Streak Stats', '["Self-hosted"]', false, 15, 'github-readme-streak-stats'),
  ('ecommerce-mern', 'ecommerce-mern', '[]', false, 16, 'ecommerce-mern'),
  ('video-calling-app-flutter', 'video-calling-app-flutter', '[]', false, 17, 'video-calling-app-flutter'),
  ('grocery-list-maker-flutter', 'grocery-list-maker-flutter', '[]', false, 18, 'grocery-list-maker-flutter'),
  ('bus-reservation-system-cpp', 'bus-reservation-system-cpp', '[]', false, 19, 'bus-reservation-system-cpp'),
  ('ecommerce-api-nodejs', 'ecommerce-api-nodejs', '[]', false, 20, 'ecommerce-api-nodejs'),
  ('repo-template', 'Repo Template', '["CI","Releases","Dependabot"]', false, 21, 'repo-template')
on conflict (repo) do update set featured = excluded.featured, "order" = excluded."order", art = excluded.art;

update services set drawing = case title
  when 'Mobile App Development' then 'mobile' when 'Web Development' then 'web'
  when 'Backend Development' then 'backend' when 'Product Strategy' then 'strategy'
  when 'DevOps' then 'devops' when 'Database Management' then 'database' end;
update funding_links set drawing = case label
  when 'GitHub Sponsors' then 'heart' when 'Ko-fi' then 'cup' when 'Buy Me a Coffee' then 'mug' end;

-- Fresh for 30 days, so that no page asks GitHub.
insert into github_cache (repo, stars, forks, language, description, homepage, readme_excerpt, fetched_at) values
  ('keepwake', 1, 0, 'Rust', 'Keep your computer awake from the command line or the tray, on macOS, Linux and Windows.', 'https://crates.io/crates/keepwake', '', now() + interval '30 days'),
  ('siphon', 2, 0, 'Go', 'Back up, restore and sync PostgreSQL, MySQL and MariaDB databases with one command line tool.', 'https://siphon.nixrajput.com', '', now() + interval '30 days'),
  ('mcp-vitest', 2, 0, 'TypeScript', 'Test Model Context Protocol (MCP) servers with Vitest: matchers, snapshots and test doubles for both SDK versions.', 'https://mcp-vitest.nixrajput.com', '', now() + interval '30 days'),
  ('ai-sdk-threads', 1, 0, 'TypeScript', 'Save and load chat threads of the Vercel AI SDK in Postgres or SQLite, with branching and resumable streams.', 'https://ai-sdk-threads.nixrajput.com', '', now() + interval '30 days'),
  ('cloudinary-dart', 10, 6, 'Dart', 'Cloudinary SDK for Dart and Flutter: upload, admin, search and signed delivery URLs, without a Flutter dependency.', 'https://pub.dev/packages/cloudinary', '', now() + interval '30 days'),
  ('flutter_carousel_widget', 47, 30, 'Dart', 'Flutter carousel with ten effects, autoplay, indicators, content-sized pages, keyboard and screen-reader support.', 'https://pub.dev/packages/flutter_carousel_widget', '', now() + interval '30 days'),
  ('get_time_ago', 27, 33, 'Dart', 'Relative time for Dart and Flutter, such as "5 minutes ago" or "in 3 days", in 22 locales with correct plurals.', 'https://pub.dev/packages/get_time_ago', '', now() + interval '30 days'),
  ('social-media-app-flutter', 121, 40, 'Dart', 'Social media app in Flutter and GetX: posts, comments, likes, followers and push notifications.', null, '', now() + interval '30 days'),
  ('portfolio-nextjs', 154, 50, 'TypeScript', 'Developer portfolio that you edit in an admin panel, not in the code. Built with Next.js and PostgreSQL.', 'https://nixrajput.com', '', now() + interval '30 days'),
  ('github-analytics', 1, 0, 'TypeScript', 'Dashboard for your GitHub profile: repositories, commits, pull requests, issues and contributions in one place.', 'https://github-analytics-dashboard.vercel.app', '', now() + interval '30 days'),
  ('LearnBook', 1, 0, 'TypeScript', 'Self-hosted study app: read, highlight, make flashcards and quizzes with AI, and review them on schedule.', null, '', now() + interval '30 days'),
  ('nixlab-web-nextjs', 2, 1, 'TypeScript', 'Website of NixLab, built with Next.js and TypeScript.', 'https://nixlab.co.in', '', now() + interval '30 days'),
  ('social-media-api-nodejs', 7, 3, 'TypeScript', 'REST API for a social media app: accounts, posts and notifications, in Node.js, Express and MongoDB.', null, '', now() + interval '30 days'),
  ('github-profile-trophy', 1, 0, 'TypeScript', 'Self-hosted trophy cards for your GitHub profile README, drawn as SVG, with 24 themes and a Redis cache.', 'https://github-profile-trophy.nixrajput.com', '', now() + interval '30 days'),
  ('github-readme-stats', 1, 0, 'JavaScript', 'Self-hosted cards for your GitHub profile README: stats, top languages, pinned repos, gists and WakaTime.', 'https://github-readme-stats.nixrajput.com', '', now() + interval '30 days'),
  ('github-readme-streak-stats', 1, 0, 'PHP', 'Self-hosted card for your GitHub profile README: total contributions, current streak and longest streak.', 'https://github-readme-streak-stats.nixrajput.com', '', now() + interval '30 days'),
  ('ecommerce-mern', 16, 4, 'JavaScript', 'Online shop with accounts, cart, checkout and product reviews, built with the MERN stack.', 'https://nixlab-shop.vercel.app', '', now() + interval '30 days'),
  ('video-calling-app-flutter', 30, 21, 'Dart', 'Video calling app for Android, built with Flutter, the Agora SDK and GetX.', null, '', now() + interval '30 days'),
  ('grocery-list-maker-flutter', 18, 3, 'Dart', 'Android app to make grocery lists and share them, built with Flutter, BLoC and Hive.', null, '', now() + interval '30 days'),
  ('bus-reservation-system-cpp', 23, 10, 'C++', 'Console app for booking bus tickets in C++, built to practise classes and file handling.', null, '', now() + interval '30 days'),
  ('ecommerce-api-nodejs', 4, 3, 'JavaScript', 'REST API for an online shop: accounts, products, cart, orders and Stripe payments, in Node.js, Express and MongoDB.', null, '', now() + interval '30 days'),
  ('repo-template', 2, 0, 'Shell', 'Template for a new repo: CI, releases, Dependabot and community files, for Rust or any other language.', null, '', now() + interval '30 days')
on conflict (repo) do update set stars = excluded.stars, forks = excluded.forks, language = excluded.language,
  description = excluded.description, homepage = excluded.homepage, fetched_at = excluded.fetched_at;
