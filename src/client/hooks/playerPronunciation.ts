// English speech-synthesis spellings for names commonly misread by browser voices.
const pronunciations: Record<string, string> = {
  'Virat Kohli': 'Viraat Kohlee', 'Rohit Sharma': 'Rohit Sharmuh',
  'Jasprit Bumrah': 'Jaspreet Bumraah', 'MS Dhoni': 'M S Dhohnee',
  'Shubman Gill': 'Shubmun Gill', 'Rishabh Pant': 'Rishabh Puhnt',
  'Suryakumar Yadav': 'Soorya Kumar Yaadav', 'Hardik Pandya': 'Haar-dik Paan-dya',
  'Ravindra Jadeja': 'Ruhvindra Juhdayja', 'Rashid Khan': 'Rasheed Khaan',
  'Yashasvi Jaiswal': 'Yushasvee Jaiswaal', 'KL Rahul': 'K L Raahul',
  'Axar Patel': 'Akshar Puh-tell', 'Arshdeep Singh': 'Arshdeep Sing',
  'Kuldeep Yadav': 'Kuldeep Yaadav', 'Kuldeep Singh Yadav': 'Kuldeep Singh Yaadav',
  'Yuzvendra Chahal': 'Yuzvendra Chuh-hull', 'Shreyas Iyer': 'Shreyus Eye-yur',
  'Ruturaj Gaikwad': 'Roo-tuh-raaj Guy-kwad', 'Sanju Samson': 'Sun-joo Sam-sun',
  'Rinku Singh': 'Rin-koo Sing', 'Sai Sudharsan': 'Sigh Sudhar-sun',
  'Varun Chakaravarthy': 'Varoon Chuh-kra-var-thee', 'Varun Chakravarthy': 'Varoon Chuh-kra-var-thee',
  'Vaibhav Suryavanshi': 'Vai-bhav Soorya-vun-shee', 'Vaibhav Sooryavanshi': 'Vai-bhav Soorya-vun-shee',
  'Mohammed Shami': 'Mohammed Shaah-mee', 'Mohammed Siraj': 'Mohammed Siraj',
  'Bhuvneshwar Kumar': 'Bhoov-nesh-war Kumar', 'Nicholas Pooran': 'Nicholas Poo-raan',
};

export function spokenPlayerName(name: string) {
  return pronunciations[name.trim()] ?? name;
}
