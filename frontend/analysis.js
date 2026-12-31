const rawData = sessionStorage.getItem("poemAnalysis");

if (!rawData) {
  
    window.location.href = "/";
} else {
    showPoem(JSON.parse(rawData));
}

function addText(containerId, heading, content) {
    const container = document.getElementById(containerId);

    const card = document.createElement("div");
    card.className = "card";
    card.setAttribute("data-tilt", "");

    const title = document.createElement("h3");
    title.className = "z";
    title.textContent = heading;

    const paragraph = document.createElement("p");
    paragraph.className = "z";
    paragraph.textContent = content;

    const glare = document.createElement("div");
    glare.className = "glare";

    card.append(title, paragraph, glare);
    container.appendChild(card);
}

function showPoem(poem) {
    document.title = poem.title + " | Lesson Bridge";

    document.getElementById("poemTitle").textContent = poem.title;
    document.getElementById("poemAuthor").textContent = poem.author;

    const original = document.getElementById("originalPoem");
    const poemText = document.createElement("div");
    poemText.className = "z";
    poemText.textContent = poem.original_poem;
    original.appendChild(poemText);

    poem.simple_explanation.forEach(item => addText("explanation", item.heading, item.content));

    poem.hidden_meanings.forEach(item => addText("hiddenMeanings", item.phrase, item.meaning));

    poem.idioms_and_metaphors.forEach(item => addText("metaphors", item.phrase, item.meaning));

    poem.similes.forEach(item => addText("similes", item.phrase, item.meaning));

    poem.vocabulary.forEach(item => addText("vocabulary", item.word, item.meaning));

    // Overall message
    const message = document.getElementById("overallMessage");
    const messageText = document.createElement("div");
    messageText.className = "z";
    messageText.style.setProperty("--z", "30px");
    messageText.textContent = poem.overall_message;
    message.appendChild(messageText);
}