import assert from "node:assert/strict";
import test from "node:test";

import {
  broadcastDescription,
  buildBroadcast,
  findNewlyLivePosts,
  notifyPosts,
  parsePost,
  postUrl,
  waitForLive,
} from "./notify-subscribers.mjs";

const post = (draft, title = "A post") =>
  `---\ntitle: "${title}"\ndescription: "About it."\npubDate: 2026-12-01\ndraft: ${draft}\n---\n\nBody\n`;

function fakeGit(files) {
  return {
    changedFiles: () => Object.keys(files.after),
    show: (rev, file) =>
      files[rev === "after" ? "after" : "before"][file] ?? null,
  };
}

test("parsePost unescapes quoted titles and reads the draft flag", () => {
  const parsed = parsePost(
    "demo",
    "---\ntitle: \"Say \\\"hi\\\" & go\"\ndescription: 'It''s ready'\ndraft: true\n---\n"
  );
  assert.deepEqual(parsed, {
    slug: "demo",
    title: 'Say "hi" & go',
    description: "It's ready",
    draft: true,
  });
  assert.equal(parsePost("demo", "# no frontmatter"), null);
});

test("findNewlyLivePosts returns only posts that just went live", () => {
  const dir = "src/content/blog";
  const posts = findNewlyLivePosts(
    "before",
    "after",
    fakeGit({
      before: {
        [`${dir}/flipped.mdx`]: post(true),
        [`${dir}/already-live.mdx`]: post(false),
        [`${dir}/still-draft.mdx`]: post(true),
      },
      after: {
        [`${dir}/flipped.mdx`]: post(false),
        [`${dir}/already-live.mdx`]: post(false, "Edited title"),
        [`${dir}/still-draft.mdx`]: post(true),
        [`${dir}/brand-new.mdx`]: post(false),
        [`${dir}/new-draft.mdx`]: post(true),
        [`${dir}/notes.txt`]: "ignored",
      },
    })
  );
  assert.deepEqual(
    posts.map(entry => entry.slug),
    ["flipped", "brand-new"]
  );
});

test("a draft flag with a trailing YAML comment still counts as a draft", () => {
  const dir = "src/content/blog";
  const posts = findNewlyLivePosts(
    "before",
    "after",
    fakeGit({
      before: {},
      after: {
        [`${dir}/held.mdx`]: post("true # hold until approved"),
        [`${dir}/ready.mdx`]: post("false # set true to hide from the site"),
        [`${dir}/odd.mdx`]: post("maybe"),
      },
    })
  );
  assert.deepEqual(
    posts.map(entry => entry.slug),
    ["ready"]
  );
});

test("buildBroadcast drafts by default, schedules in send mode, and escapes HTML", () => {
  const now = new Date("2026-12-14T12:00:00.000Z");
  const input = {
    slug: "demo",
    title: "Tom & <Jerry>",
    description: 'Say "hi"',
  };
  const options = {
    siteUrl: "https://example.com/",
    sendDelayMinutes: 15,
    now,
  };

  const draft = buildBroadcast(input, { ...options, mode: "draft" });
  assert.equal(draft.send_at, null);
  assert.equal(draft.description, broadcastDescription("demo"));
  assert.match(draft.content, /Tom &amp; &lt;Jerry&gt;/);
  assert.match(draft.content, /href="https:\/\/example\.com\/blog\/demo\/"/);
  assert.equal("email_template_id" in draft, false);

  const send = buildBroadcast(input, {
    ...options,
    mode: "send",
    templateId: 7,
  });
  assert.equal(send.send_at, "2026-12-14T12:15:00.000Z");
  assert.equal(send.email_template_id, 7);
});

test("notifyPosts skips posts Kit already has and never contacts Kit in dry-run", async () => {
  const created = [];
  const kit = {
    findBroadcastByDescription: async description =>
      description === broadcastDescription("seen") ? { id: 9 } : null,
    createBroadcast: async payload => {
      created.push(payload);
      return { id: 42 };
    },
  };
  const base = {
    siteUrl: "https://example.com",
    sendDelayMinutes: 15,
    log: () => {},
  };
  const posts = [
    { slug: "seen", title: "Seen", description: "d", draft: false },
    { slug: "fresh", title: "Fresh", description: "d", draft: false },
  ];

  const results = await notifyPosts({ ...base, posts, mode: "draft", kit });
  assert.deepEqual(
    results.map(result => result.outcome),
    ["skipped", "draft"]
  );
  assert.equal(created.length, 1);

  const dry = await notifyPosts({ ...base, posts, mode: "dry-run", kit: null });
  assert.deepEqual(
    dry.map(result => result.outcome),
    ["dry-run", "dry-run"]
  );
});

test("notifyPosts refuses a bulk publish and does not send until the page is live", async () => {
  const many = Array.from({ length: 4 }, (_, index) => ({
    slug: `post-${index}`,
    title: "T",
    description: "d",
    draft: false,
  }));
  await assert.rejects(
    notifyPosts({
      posts: many,
      mode: "dry-run",
      siteUrl: "https://example.com",
      sendDelayMinutes: 15,
      log: () => {},
    }),
    /Refusing to notify for 4 posts/
  );

  let created = 0;
  await assert.rejects(
    notifyPosts({
      posts: [many[0]],
      mode: "send",
      siteUrl: "https://example.com",
      sendDelayMinutes: 15,
      kit: {
        findBroadcastByDescription: async () => null,
        createBroadcast: async () => {
          created += 1;
          return { id: 1 };
        },
      },
      waitForLiveImpl: async () => false,
      log: () => {},
    }),
    /was not emailed/
  );
  assert.equal(created, 0);
});

test("waitForLive retries until the page responds", async () => {
  let calls = 0;
  const live = await waitForLive(postUrl("https://example.com", "demo"), {
    fetchImpl: async () => ({ ok: ++calls >= 3 }),
    sleep: async () => {},
    attempts: 5,
  });
  assert.equal(live, true);
  assert.equal(calls, 3);

  const never = await waitForLive("https://example.com/x/", {
    fetchImpl: async () => ({ ok: false }),
    sleep: async () => {},
    attempts: 2,
  });
  assert.equal(never, false);
});
