# sh-tudy shroom
#### Video Demo:  <https://youtu.be/6gC8NavewR0>
#### Description
sh-tudy shroom is a light-weighted online study room inspired by [Sleep Town](https://sleeptown.seekrtech.com/) by [Seekrtech](https://seekrtech.com/en/). By creating a room and inviting up to three friends, you can study quitely with friends, as mushrooms of your profile colors grow on the background as a reward. Inspired by [When2meet](https://www.when2meet.com/) conceptually, sh-tudy shroom aims to simplify the user flow even more by taking away the register and login aspect, and making the application web-based. 


Different from When2meet, sh-tudy shroom gives users a sense of accomplishment from each study sessions, so this has to be made clear by a snapshot of the mushrooms grown from each sessions, and a homepage full of those snapshots. Therefore the trick is to balance creating a profile but making the registration light-weighted. Adviced by Codex, I decided to use cookies to remember users, and made a profile page that randomly assign profile colors and mushroom names to first time users. This is the welcome.html page, the profile colors are stored in helpers.py, and the mushroom names are stored in display_names.json. As for each profiles, I defined functions in helpers.py that generates new tokens for each new user, just like encrypting passwords in the finance problem set. Then profiles are inserted into tables in studyroom.db, and therefore each time a user visits this website without clearing their cookies, their profiles are remembered. I designed sh-tudy shroom this way because I would download a bunch of interesting applications, but only use them once before burrying them in my phone until it's out of space, or register for a website that I would only use once and receive disturbing emails promotions from them everyday. 


Then it comes to the magic behind growing mushrooms. sh-tudy shroom supports a alterning 45-minute focus session and a 10-minute break session once you have set the study schedule, and the mushrooms' growth is dependent of the length of this study. While I wished the mushrooms could be three-dimensional, I had little knowledge about 3D modeling on web but knowing there's a tool called three.js. So with the advice from Codex, and the collaboration with Grok, I created a mushroom garden with scene.js accessing the 3D models and controlling how they grow, and used garden.py to recreate how mushrooms randomly grow in gardens with random seeding spot, random counts, and spots on the cap. This was the most challenging part of the project because it was so abstract to use metrics to control the sizes of 3D models without previewing it. 


The part of the program that I'm most proud of is timer.py, which defines all functions calculating time, and detecting with state the room is currently in. I initially allowed users to choose the length of focus sessions, skip breaks, and end the study early. But his tripled the programming work, and the idea that I had to use too many variables to calculate just one simple math problem caught me thinking for hours without progress. So to simplify everything, I took back some control from users, so that the focus length (45 mins) and the break length (10 mins) are now constants. Then I rethought about the most intuitive user flow. Users now could just choose a time that they want to study until instead of letting the focus length determine the end time. Then recalling from week 0 when Professor Malan turned on and off the light bulbs, I realized that focus sessions and break sessions are basically booleans. So in timer.py, I could calculate everytime when the state switches, using just the timestamp that the user started the room, and the end time they've selected, store them in a timetable list, and then determine the state and the rounds of focus sessions based on merely where they are in the list. Also, the 0th element in the list would always be the start of the first focus session, then comes the start of a break session as the 1st element, and so on, and the even indexes would always be focus sessions, the odd indexes would always be breaks. Hence my struggle for hours has been simplified into a math problem. 


After completing this minimal version of sh-tudy shroom, I realized there's more I wish to do. When testing connection with multiple users in one room, my first instinct was to publish this website to github. But soon did I find out that this didn't work. So I had to test locally with multiple browsers opened: chrome, safari, cursor's built-in browser... So to let sh-tudy shroom really make a difference and help it's users, the next step that I want to take is to try publishing the website for real, and test with my friends. I would also try to give back the freedom to select focus lengths and skip breaks, and maybe add some features that doesn't distract hardworking users, but adds a little more interaction between the study group. So to speak, I'm satisfied with what I have so far, and know where sh-tudy shroom is going in the future.


#### Credits

Thanks to Codex for helping me clarify my thoughts when designing the program. Through our conversation on web cookies and three.js, I learned more about the handy tools in the field. 

Thanks to Grok for helping me with the parts that were not covered in cs50, boosting my productivity, and correcting my syntax errors. 

Thanks to Chillax font which suits this project really well. 
[Chillax Font](https://www.fontshare.com/fonts/chillax) by [Fontshare](https://www.fontshare.com/)

Thanks to leha_pu who designed such adorable mushroom models. 
[Mushrooms](https://sketchfab.com/3d-models/mushrooms-f9dbd4c34a4f4389bf3901527ecc89a0) by [leha_pu](https://sketchfab.com/leha_pu), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted for this project by isolating five individual mushrooms, adjusting origins and scale, and modifying materials, colors and spot patterns.


