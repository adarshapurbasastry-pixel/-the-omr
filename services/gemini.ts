import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisResult, QuestionPaperAnalysis } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Helper to convert blob to base64
export const blobToBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      // Remove data url prefix (e.g. "data:image/jpeg;base64,")
      const base64 = base64String.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

export const analyzeAnswerKey = async (imageBlob: Blob): Promise<AnalysisResult> => {
  const base64Data = await blobToBase64(imageBlob);

  const prompt = `
    Analyze this image of an answer key.
    
    Task: Extract Question Numbers and the Answer inside the box/cell next to it.

    Visual Structure:
    - Look for **Bold** Question Numbers (e.g., 1, 2, Q1).
    - Look for the **Answer** written explicitly inside a **Box**, **Rectangle**, or **Grid Cell** associated with that number.
    
    Output Requirements:
    - JSON format.
    - List of pairs: { questionNumber, answer }.
    - 'answer' should be the text found INSIDE the box (e.g. 'A', 'B', 'Option 1').
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview', // Keep Flash for Answer Key (Speed)
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: imageBlob.type || 'image/jpeg',
              data: base64Data
            }
          },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            pairs: {
              type: Type.ARRAY,
              description: "List of identified question and answer pairs",
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNumber: {
                    type: Type.STRING,
                    description: "The number (e.g. '1', '5')"
                  },
                  answer: {
                    type: Type.STRING,
                    description: "The content inside the box (e.g. 'A', 'B')"
                  }
                },
                required: ["questionNumber", "answer"]
              }
            }
          }
        }
      }
    });

    const jsonText = response.text || "{}";
    const data = JSON.parse(jsonText);
    
    const processedPairs = (data.pairs || []).map((p: any, idx: number) => ({
      ...p,
      id: `qa-${Date.now()}-${idx}`,
      isRevealed: false
    }));

    return {
      pairs: processedPairs,
      rawText: jsonText
    };

  } catch (error) {
    console.error("Gemini Analysis Failed:", error);
    throw error;
  }
};

export const analyzeQuestionPaper = async (fileBlob: Blob): Promise<QuestionPaperAnalysis> => {
  const base64Data = await blobToBase64(fileBlob);

  const prompt = `
    You are an expert OCR engine specializing in academic question papers. 
    
    Task: Extract the full text for every Question Number with high fidelity.
    
    Critical Instructions for "Competent" Extraction:
    1. **Layout Handling**: The document may have multiple columns. Read column-by-column, then top-to-bottom. Do NOT merge text across columns incorrectly.
    2. **Options**: If a question has multiple choice options (A, B, C, D), include them *all* in the 'text' field, clearly formatted.
    3. **Math/Science**: If you encounter mathematical formulas, scientific notation, or chemical equations, preserve them in a readable format (e.g., using standard text representation or LaTeX-like notation where clear).
    4. **Context**: Include any instructions or passage text that immediately precedes a question if it is necessary to answer it.
    5. **Numbering**: Identify the question number strictly (e.g., "1.", "Q1", "5)"). 

    Output strictly in the requested JSON schema.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-preview', // Use Pro for Question Paper (Better OCR/Accuracy)
      contents: {
        parts: [
          { inlineData: { mimeType: fileBlob.type || 'application/pdf', data: base64Data } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  number: { type: Type.STRING },
                  text: { type: Type.STRING }
                },
                required: ["number", "text"]
              }
            }
          }
        }
      }
    });

    const jsonText = response.text || "{}";
    return JSON.parse(jsonText);
  } catch (error) {
    console.error("QP Analysis Failed:", error);
    throw error;
  }
};

export const getExplanation = async (questionText: string, answer: string): Promise<string> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `
        You are a tutor. Explain why the answer is "${answer}" for this question:
        "${questionText}"
        
        Keep it concise (max 3 sentences). If it's math, show the calculation step. 
        Tone: Encouraging and clear.
      `
    });
    return response.text || "No explanation available.";
  } catch (error) {
    console.error("Explanation Failed:", error);
    return "Could not generate explanation.";
  }
};