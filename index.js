
const allowedOrigin = "https://rampur-somajkallyan.github.io";

function cors(request) {
  const origin = request.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin":
      origin === allowedOrigin ? origin : allowedOrigin,
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: {
      ...headers,
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = cors(request);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    try {
      // নতুন সদস্য নিবন্ধন
      if (url.pathname === "/api/register" && request.method === "POST") {
        const data = await request.json();

        const name = String(data.name || "").trim();
        const father = String(data.father || "").trim();
        const phone = String(data.phone || "").trim();
        const email = String(data.email || "").trim();
        const address = String(data.address || "").trim();

        if (!name || !father || !phone || !address) {
          return json({
            success: false,
            message: "নাম, পিতা/স্বামীর নাম, মোবাইল ও ঠিকানা দিন।"
          }, 400, headers);
        }

        await env.DB.prepare(
          "INSERT INTO members (name,father,phone,email,address) VALUES (?,?,?,?,?)"
        ).bind(name, father, phone, email || null, address).run();

        return json({
          success: true,
          message: "আপনার নিবন্ধন আবেদন জমা হয়েছে। অনুমোদনের জন্য অপেক্ষা করুন।"
        }, 200, headers);
      }

      // অনুমোদিত সদস্যদের তালিকা
      if (url.pathname === "/api/members/approved" && request.method === "GET") {
        const q = await env.DB.prepare(
          "SELECT id,name FROM members WHERE status='approved' ORDER BY id DESC LIMIT 500"
        ).all();

        return json({
          success: true,
          members: q.results || []
        }, 200, headers);
      }

      // প্রকাশিত নোটিশ
      if (url.pathname === "/api/notices" && request.method === "GET") {
        const q = await env.DB.prepare(
          "SELECT id,title,body,created_at FROM notices WHERE published=1 ORDER BY id DESC LIMIT 30"
        ).all();

        return json({
          success: true,
          notices: q.results || []
        }, 200, headers);
      }

      // অ্যাডমিন API
      if (url.pathname.startsWith("/api/admin/")) {
        const auth = request.headers.get("Authorization") || "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";

        if (!env.ADMIN_TOKEN || token !== env.ADMIN_TOKEN) {
          return json({
            success: false,
            message: "অ্যাডমিন টোকেন সঠিক নয়।"
          }, 401, headers);
        }

        // আবেদন দেখা
        if (url.pathname === "/api/admin/members" && request.method === "GET") {
          const status = ["pending", "approved", "rejected"].includes(
            url.searchParams.get("status")
          ) ? url.searchParams.get("status") : "pending";

          const q = await env.DB.prepare(
            "SELECT id,name,father,phone,email,address,status,created_at FROM members WHERE status=? ORDER BY id DESC LIMIT 500"
          ).bind(status).all();

          return json({
            success: true,
            members: q.results || []
          }, 200, headers);
        }

        // আবেদন অনুমোদন বা বাতিল
        if (url.pathname === "/api/admin/status" && request.method === "POST") {
          const data = await request.json();
          const id = Number(data.id);
          const status = String(data.status || "");

          if (!Number.isInteger(id) || id < 1 ||
              !["pending", "approved", "rejected"].includes(status)) {
            return json({
              success: false,
              message: "তথ্য সঠিক নয়।"
            }, 400, headers);
          }

          const q = await env.DB.prepare(
            "UPDATE members SET status=? WHERE id=?"
          ).bind(status, id).run();

          if (!q.meta?.changes) {
            return json({
              success: false,
              message: "আবেদনটি পাওয়া যায়নি।"
            }, 404, headers);
          }

          return json({
            success: true,
            message: "আবেদনের অবস্থা হালনাগাদ হয়েছে।"
          }, 200, headers);
        }

        // অ্যাডমিন নোটিশ দেখা
        if (url.pathname === "/api/admin/notices" && request.method === "GET") {
          const q = await env.DB.prepare(
            "SELECT id,title,body,created_at FROM notices ORDER BY id DESC LIMIT 100"
          ).all();

          return json({
            success: true,
            notices: q.results || []
          }, 200, headers);
        }

        // নতুন নোটিশ প্রকাশ
        if (url.pathname === "/api/admin/notices" && request.method === "POST") {
          const data = await request.json();
          const title = String(data.title || "").trim();
          const body = String(data.body || "").trim();

          if (!title || !body) {
            return json({
              success: false,
              message: "নোটিশের শিরোনাম ও বিস্তারিত লিখুন।"
            }, 400, headers);
          }

          await env.DB.prepare(
            "INSERT INTO notices(title,body,published) VALUES(?,?,1)"
          ).bind(title, body).run();

          return json({
            success: true,
            message: "নোটিশ প্রকাশিত হয়েছে।"
          }, 200, headers);
        }

        // নোটিশ মুছে ফেলা
        if (url.pathname === "/api/admin/notices" && request.method === "DELETE") {
          const data = await request.json();
          const id = Number(data.id);

          if (!Number.isInteger(id) || id < 1) {
            return json({
              success: false,
              message: "নোটিশ আইডি সঠিক নয়।"
            }, 400, headers);
          }

          await env.DB.prepare(
            "DELETE FROM notices WHERE id=?"
          ).bind(id).run();

          return json({
            success: true,
            message: "নোটিশ মুছে ফেলা হয়েছে।"
          }, 200, headers);
        }
      }

      return json({
        success: false,
        message: "API endpoint পাওয়া যায়নি।"
      }, 404, headers);

    } catch (error) {
      return json({
        success: false,
        message: "সার্ভারে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।"
      }, 500, headers);
    }
  }
};
