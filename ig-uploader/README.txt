REEL UPLOADER - SETUP

1. Instagram: make sure @erlaotangshuipu is a Business account linked to a Facebook Page you manage.
2. developers.facebook.com: create an app, add Instagram with Facebook Login for Business.
   For your own account, Standard Access is enough (no App Review).
3. Get an access token with: instagram_basic, instagram_content_publish,
   pages_show_list, pages_read_engagement. Also get your Instagram user ID.
   Use a long-lived token. Tokens can expire, so replace it if posting stops working.
4. Put server.js on a Node 18+ host that uses HTTPS. Start command: node server.js
   Add these environment variables on the host:
     IG_USER_ID      optional, looked up automatically if left out
     IG_USERNAME     optional, default erlaotangshuipu
     ACCESS_TOKEN    your token
     SITE_PASSWORD   a long password, 12+ characters
5. Open the host's link on your phone, choose a video, write a caption, Post now.

Never share your token or paste it into a chat.
Check the host allows large uploads; some free hosts limit request size.
